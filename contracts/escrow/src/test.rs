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

#[contract]
struct TestRegistry;

#[contractimpl]
impl TestRegistry {
    pub fn __constructor(env: Env, expires_at: u64) {
        env.storage()
            .instance()
            .set(&symbol_short!("expiry"), &expires_at);
    }

    pub fn eligible(env: Env, _wallet: Address, principal: i128, term_months: u32) -> bool {
        let expires_at: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("expiry"))
            .unwrap();
        env.ledger().timestamp() < expires_at && principal <= 50 && term_months <= 2
    }
}

impl Fixture {
    fn new() -> Self {
        Self::with_registry(false)
    }

    fn with_registry(check_eligibility: bool) -> Self {
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.ledger().set_timestamp(1_000);
        env.mock_all_auths();
        let signer = SigningKey::from_bytes(&[7; 32]);
        let registrar = BytesN::from_array(&env, signer.verifying_key().as_bytes());
        let lender = Address::generate(&env);
        let borrower = Address::generate(&env);
        let asset_admin = Address::generate(&env);
        let token = env.register_stellar_asset_contract_v2(asset_admin.clone());
        let asset = token.address();
        token::StellarAssetClient::new(&env, &asset).mint(&lender, &70);
        let expires_at = if check_eligibility {
            1_050u64
        } else {
            u64::MAX
        };
        let registry = env.register(TestRegistry, (expires_at,));
        let contract = env.register(LoanEscrowContract, (&registrar, &asset, &registry));
        let terms = Terms {
            borrower,
            lender,
            principal: 50,
            offer_hash: BytesN::from_array(&env, &[9; 32]),
            installments: soroban_sdk::vec![
                &env,
                Installment {
                    principal: 24,
                    interest: 3
                },
                Installment {
                    principal: 26,
                    interest: 1
                },
            ],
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
            symbol_short!("p2p_v2"),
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
fn checks_registry_again_before_disbursement() {
    let f = Fixture::with_registry(true);
    f.fund();
    f.env.ledger().set_timestamp(1_050);
    let accept = f.permit(symbol_short!("accept"), 1_100, &f.terms);
    assert!(matches!(
        f.client().try_accept(&f.id, &1_100, &accept),
        Err(Ok(Error::IneligibleBorrower))
    ));
    assert_eq!(f.balance(&f.terms.borrower), 0);
    assert_eq!(f.balance(&f.contract), 50);
}

#[test]
fn expired_registry_proof_stops_funding() {
    let f = Fixture::with_registry(true);
    f.env.ledger().set_timestamp(1_050);
    let fund = f.permit(symbol_short!("fund"), 1_100, &f.terms);
    assert!(matches!(
        f.client().try_fund(&f.id, &f.terms, &1_100, &fund),
        Err(Ok(Error::IneligibleBorrower))
    ));
    assert_eq!(f.balance(&f.terms.lender), 70);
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

#[test]
fn pays_exact_installments_in_order_and_settles_only_after_full_payment() {
    let f = Fixture::new();
    f.fund();
    let client = f.client();
    assert!(matches!(
        client.try_repay(&f.id, &1),
        Err(Ok(Error::WrongPhase))
    ));
    let accept = f.permit(symbol_short!("accept"), 1_100, &f.terms);
    let disbursed = client.accept(&f.id, &1_100, &accept);
    assert_eq!(disbursed.disbursed_at, 1_000);
    assert_eq!(disbursed.settled_at, 0);
    assert!(matches!(
        client.try_repay(&f.id, &2),
        Err(Ok(Error::InvalidInstallment))
    ));
    f.env.mock_auths(&[]);
    assert!(client.try_repay(&f.id, &1).is_err());
    f.env.mock_all_auths();
    f.env.ledger().set_timestamp(1_010);
    let first = client.repay(&f.id, &1);
    assert_eq!(first.phase, Phase::Disbursed);
    assert_eq!(first.paid_at.get(0), Some(1_010));
    assert_eq!(f.balance(&f.terms.lender), 47);
    assert!(matches!(
        client.try_repay(&f.id, &1),
        Err(Ok(Error::InvalidInstallment))
    ));
    // A failed token transfer leaves the second installment unpaid.
    assert!(client.try_repay(&f.id, &2).is_err());
    assert_eq!(client.inspect(&f.id).0.unwrap().paid_at.len(), 1);
    token::StellarAssetClient::new(&f.env, &f.asset).mint(&f.terms.borrower, &4);
    f.env.ledger().set_timestamp(1_020);
    let final_payment = client.repay(&f.id, &2);
    assert_eq!(final_payment.phase, Phase::Settled);
    assert_eq!(final_payment.settled_at, 1_020);
    assert_eq!(final_payment.disbursed_at, 1_000);
    assert_eq!(final_payment.paid_at.len(), 2);
    assert_eq!(f.balance(&f.terms.borrower), 0);
    assert_eq!(f.balance(&f.terms.lender), 74);
    assert_eq!(f.balance(&f.contract), 0);
    assert!(matches!(
        client.try_repay(&f.id, &2),
        Err(Ok(Error::WrongPhase))
    ));
}

#[test]
fn rejects_funding_if_schedule_principal_does_not_match_the_loan() {
    let f = Fixture::new();
    let mut invalid = f.terms.clone();
    invalid.installments.pop_back();
    let permit = f.permit(symbol_short!("fund"), 1_100, &invalid);
    assert!(matches!(
        f.client().try_fund(&f.id, &invalid, &1_100, &permit),
        Err(Ok(Error::InvalidTerms))
    ));
    assert_eq!(f.balance(&f.terms.lender), 70);
}
