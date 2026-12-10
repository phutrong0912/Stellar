#![cfg(test)]

use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::testutils::{Address as _, EnvTestConfig, Ledger};

struct Fixture {
    env: Env,
    contract: Address,
    asset: Address,
    signer: SigningKey,
    terms: Terms,
    id: BytesN<16>,
}

impl Fixture {
    fn new() -> Self {
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.ledger().set_timestamp(1_000);
        env.mock_all_auths();
        let signer = SigningKey::from_bytes(&[7; 32]);
        let registrar = BytesN::from_array(&env, signer.verifying_key().as_bytes());
        let lender = Address::generate(&env);
        let borrower = Address::generate(&env);
        let token = env.register_stellar_asset_contract_v2(Address::generate(&env));
        let asset = token.address();
        token::StellarAssetClient::new(&env, &asset).mint(&lender, &70);
        let contract = env.register(LoanEscrowContract, (&registrar, &asset));
        let terms = Terms {
            borrower,
            lender,
            principal: 50,
            offer_hash: BytesN::from_array(&env, &[9; 32]),
        };
        let id = BytesN::from_array(&env, &[3; 16]);
        Self {
            env,
            contract,
            asset,
            signer,
            terms,
            id,
        }
    }

    fn client(&self) -> LoanEscrowContractClient<'_> {
        LoanEscrowContractClient::new(&self.env, &self.contract)
    }

    fn permit(&self, action: Symbol, until: u64, terms: &Terms) -> BytesN<64> {
        let payload = (
            symbol_short!("p2p_v1"),
            self.contract.clone(),
            action,
            self.id.clone(),
            terms.clone(),
            until,
        );
        let hash = self.env.crypto().sha256(&payload.to_xdr(&self.env));
        BytesN::from_array(&self.env, &self.signer.sign(&hash.to_array()).to_bytes())
    }

    fn balance(&self, target: &Address) -> i128 {
        token::Client::new(&self.env, &self.asset).balance(target)
    }

    fn fund(&self) {
        let signature = self.permit(symbol_short!("fund"), 1_100, &self.terms);
        let result = self
            .client()
            .fund(&self.id, &self.terms, &1_100, &signature);
        assert_eq!(result.phase, Phase::Funded);
        assert_eq!(result.accept_until, 87_400);
        assert_eq!(self.balance(&self.terms.lender), 20);
        assert_eq!(self.balance(&self.contract), 50);
    }
}

#[test]
fn funds_once_and_disburses_only_after_fresh_accept_permit() {
    let f = Fixture::new();
    f.fund();
    let client = f.client();
    let fund = f.permit(symbol_short!("fund"), 1_100, &f.terms);
    assert!(matches!(
        client.try_fund(&f.id, &f.terms, &1_100, &fund),
        Err(Ok(Error::AlreadyFunded))
    ));
    assert!(matches!(
        client.try_refund(&f.id),
        Err(Ok(Error::RefundTooEarly))
    ));
    let accept = f.permit(symbol_short!("accept"), 1_100, &f.terms);
    assert!(client.try_accept(&f.id, &1_100, &fund).is_err());
    assert_eq!(
        client.accept(&f.id, &1_100, &accept).phase,
        Phase::Disbursed
    );
    assert_eq!(f.balance(&f.terms.borrower), 50);
    assert_eq!(f.balance(&f.contract), 0);
    assert!(matches!(
        client.try_accept(&f.id, &1_100, &accept),
        Err(Ok(Error::WrongPhase))
    ));
    assert!(matches!(
        client.try_refund(&f.id),
        Err(Ok(Error::WrongPhase))
    ));
}

#[test]
fn expired_or_changed_funding_authorization_moves_no_tokens() {
    let f = Fixture::new();
    let client = f.client();
    let signature = f.permit(symbol_short!("fund"), 1_010, &f.terms);
    let mut modified = f.terms.clone();
    modified.principal -= 1;
    assert!(client
        .try_fund(&f.id, &modified, &1_010, &signature)
        .is_err());
    f.env.ledger().set_timestamp(1_010);
    assert!(matches!(
        client.try_fund(&f.id, &f.terms, &1_010, &signature),
        Err(Ok(Error::PermitExpired))
    ));
    assert_eq!(f.balance(&f.terms.lender), 70);
}

#[test]
fn at_deadline_refund_returns_to_the_original_lender() {
    let f = Fixture::new();
    f.fund();
    f.env.ledger().set_timestamp(87_400);
    let client = f.client();
    let accept = f.permit(symbol_short!("accept"), 87_500, &f.terms);
    assert!(matches!(
        client.try_accept(&f.id, &87_500, &accept),
        Err(Ok(Error::AcceptWindowClosed))
    ));
    assert_eq!(client.refund(&f.id).phase, Phase::Refunded);
    assert_eq!(f.balance(&f.terms.lender), 70);
    assert_eq!(f.balance(&f.terms.borrower), 0);
    assert_eq!(f.balance(&f.contract), 0);
}

#[test]
fn borrower_cancellation_returns_funds_to_the_lender() {
    let f = Fixture::new();
    f.fund();
    assert_eq!(f.client().cancel(&f.id).phase, Phase::Refunded);
    assert_eq!(f.balance(&f.terms.lender), 70);
    assert_eq!(f.balance(&f.terms.borrower), 0);
}

#[test]
fn registrar_permit_alone_cannot_spend_the_lender_balance() {
    let f = Fixture::new();
    let signature = f.permit(symbol_short!("fund"), 1_100, &f.terms);
    f.env.mock_auths(&[]);
    assert!(f
        .client()
        .try_fund(&f.id, &f.terms, &1_100, &signature)
        .is_err());
    assert_eq!(f.balance(&f.terms.lender), 70);
    assert_eq!(f.balance(&f.contract), 0);
}
