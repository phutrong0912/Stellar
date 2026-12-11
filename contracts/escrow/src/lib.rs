#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, xdr::ToXdr, Address,
    BytesN, Env, IntoVal, String, Symbol, Vec,
};

const ACCEPT_WINDOW: u64 = 86_400;
// Retain the contract and its loans across the six-month schedule.
const KEEP_ALIVE: u32 = 4_000_000;
const MAX_INSTALLMENTS: u32 = 6;

#[contracttype]
#[derive(Clone)]
pub struct Installment {
    pub principal: i128,
    pub interest: i128,
}

#[contracttype]
#[derive(Clone)]
pub struct Terms {
    pub borrower: Address,
    pub lender: Address,
    pub principal: i128,
    pub offer_hash: BytesN<32>,
    pub installments: Vec<Installment>,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Phase {
    Funded,
    Disbursed,
    Refunded,
    Settled,
}

#[contracttype]
#[derive(Clone)]
pub struct Loan {
    pub terms: Terms,
    pub phase: Phase,
    pub funded_at: u64,
    pub accept_until: u64,
    pub disbursed_at: u64,
    pub paid_at: Vec<u64>,
    pub settled_at: u64,
}

#[contracttype]
enum Key {
    Registrar,
    Asset,
    Reputation,
    Loan(BytesN<16>),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    InvalidTerms = 1,
    PermitExpired = 2,
    AlreadyFunded = 3,
    MissingLoan = 4,
    WrongPhase = 5,
    AcceptWindowClosed = 6,
    RefundTooEarly = 7,
    TimeOverflow = 8,
    InvalidInstallment = 9,
    AmountOverflow = 10,
    IneligibleBorrower = 11,
}

#[contract]
pub struct LoanEscrowContract;

fn keep_alive(env: &Env, key: &Key) {
    let target = env.storage().max_ttl().min(KEEP_ALIVE);
    env.storage()
        .persistent()
        .extend_ttl(key, target / 2, target);
    env.storage().instance().extend_ttl(target / 2, target);
}

fn require_eligible(env: &Env, terms: &Terms) -> Result<(), Error> {
    let registry = LoanEscrowContract::registry(env.clone());
    let eligible: bool = env.invoke_contract(
        &registry,
        &symbol_short!("eligible"),
        (
            terms.borrower.clone(),
            terms.principal,
            terms.installments.len(),
        )
            .into_val(env),
    );
    if !eligible {
        return Err(Error::IneligibleBorrower);
    }
    Ok(())
}

fn verify_permit(
    env: &Env,
    action: Symbol,
    loan_id: &BytesN<16>,
    terms: &Terms,
    expires_at: u64,
    signature: &BytesN<64>,
) -> Result<(), Error> {
    if env.ledger().timestamp() >= expires_at {
        return Err(Error::PermitExpired);
    }
    let registrar: BytesN<32> = env.storage().instance().get(&Key::Registrar).unwrap();
    let payload = (
        symbol_short!("p2p_v2"),
        env.current_contract_address(),
        action,
        loan_id.clone(),
        terms.clone(),
        expires_at,
    );
    let hash = env.crypto().sha256(&payload.to_xdr(env));
    env.crypto()
        .ed25519_verify(&registrar, &hash.to_bytes().into(), signature);
    Ok(())
}

fn load_phase(env: &Env, key: &Key, phase: Phase) -> Result<Loan, Error> {
    let loan: Loan = env
        .storage()
        .persistent()
        .get(key)
        .ok_or(Error::MissingLoan)?;
    if loan.phase != phase {
        return Err(Error::WrongPhase);
    }
    Ok(loan)
}

fn finish(env: &Env, key: &Key, mut loan: Loan, phase: Phase, recipient: &Address) -> Loan {
    let asset: Address = env.storage().instance().get(&Key::Asset).unwrap();
    loan.phase = phase;
    if phase == Phase::Disbursed {
        loan.disbursed_at = env.ledger().timestamp();
    } else {
        loan.settled_at = env.ledger().timestamp();
    }
    env.storage().persistent().set(key, &loan);
    keep_alive(env, key);
    token::Client::new(env, &asset).transfer(
        &env.current_contract_address(),
        recipient,
        &loan.terms.principal,
    );
    loan
}

fn validate_terms(terms: &Terms) -> Result<(), Error> {
    if terms.principal <= 0
        || terms.borrower == terms.lender
        || terms.installments.is_empty()
        || terms.installments.len() > MAX_INSTALLMENTS
    {
        return Err(Error::InvalidTerms);
    }
    let mut principal = 0_i128;
    let mut interest = 0_i128;
    for installment in terms.installments.iter() {
        if installment.principal <= 0 || installment.interest < 0 {
            return Err(Error::InvalidTerms);
        }
        principal = principal
            .checked_add(installment.principal)
            .ok_or(Error::AmountOverflow)?;
        interest = interest
            .checked_add(installment.interest)
            .ok_or(Error::AmountOverflow)?;
    }
    if principal != terms.principal {
        return Err(Error::InvalidTerms);
    }
    principal
        .checked_add(interest)
        .ok_or(Error::AmountOverflow)?;
    Ok(())
}

#[contractimpl]
impl LoanEscrowContract {
    pub fn __constructor(env: Env, registrar: BytesN<32>, asset: Address, registry: Address) {
        env.storage().instance().set(&Key::Registrar, &registrar);
        env.storage().instance().set(&Key::Asset, &asset);
        env.storage().instance().set(&Key::Reputation, &registry);
        let target = env.storage().max_ttl().min(KEEP_ALIVE);
        env.storage().instance().extend_ttl(target / 2, target);
    }

    pub fn version(env: Env) -> String {
        String::from_str(&env, "p2p-escrow-v3")
    }

    pub fn registry(env: Env) -> Address {
        env.storage().instance().get(&Key::Reputation).unwrap()
    }

    pub fn settings(env: Env) -> (BytesN<32>, Address) {
        (
            env.storage().instance().get(&Key::Registrar).unwrap(),
            env.storage().instance().get(&Key::Asset).unwrap(),
        )
    }

    pub fn inspect(env: Env, loan_id: BytesN<16>) -> (Option<Loan>, u64) {
        (
            env.storage().persistent().get(&Key::Loan(loan_id)),
            env.ledger().timestamp(),
        )
    }

    pub fn fund(
        env: Env,
        loan_id: BytesN<16>,
        terms: Terms,
        expires_at: u64,
        signature: BytesN<64>,
    ) -> Result<Loan, Error> {
        let key = Key::Loan(loan_id.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyFunded);
        }
        validate_terms(&terms)?;
        verify_permit(
            &env,
            symbol_short!("fund"),
            &loan_id,
            &terms,
            expires_at,
            &signature,
        )?;
        terms.lender.require_auth();
        require_eligible(&env, &terms)?;
        let asset: Address = env.storage().instance().get(&Key::Asset).unwrap();
        let now = env.ledger().timestamp();
        let loan = Loan {
            terms,
            phase: Phase::Funded,
            funded_at: now,
            accept_until: now.checked_add(ACCEPT_WINDOW).ok_or(Error::TimeOverflow)?,
            disbursed_at: 0,
            paid_at: Vec::new(&env),
            settled_at: 0,
        };
        env.storage().persistent().set(&key, &loan);
        keep_alive(&env, &key);
        token::Client::new(&env, &asset).transfer(
            &loan.terms.lender,
            env.current_contract_address(),
            &loan.terms.principal,
        );
        Ok(loan)
    }

    pub fn accept(
        env: Env,
        loan_id: BytesN<16>,
        expires_at: u64,
        signature: BytesN<64>,
    ) -> Result<Loan, Error> {
        let key = Key::Loan(loan_id.clone());
        let loan = load_phase(&env, &key, Phase::Funded)?;
        if env.ledger().timestamp() >= loan.accept_until {
            return Err(Error::AcceptWindowClosed);
        }
        verify_permit(
            &env,
            symbol_short!("accept"),
            &loan_id,
            &loan.terms,
            expires_at,
            &signature,
        )?;
        let borrower = loan.terms.borrower.clone();
        borrower.require_auth();
        require_eligible(&env, &loan.terms)?;
        Ok(finish(&env, &key, loan, Phase::Disbursed, &borrower))
    }

    pub fn cancel(env: Env, loan_id: BytesN<16>) -> Result<Loan, Error> {
        let key = Key::Loan(loan_id);
        let loan = load_phase(&env, &key, Phase::Funded)?;
        loan.terms.borrower.require_auth();
        let lender = loan.terms.lender.clone();
        Ok(finish(&env, &key, loan, Phase::Refunded, &lender))
    }

    pub fn refund(env: Env, loan_id: BytesN<16>) -> Result<Loan, Error> {
        let key = Key::Loan(loan_id);
        let loan = load_phase(&env, &key, Phase::Funded)?;
        if env.ledger().timestamp() < loan.accept_until {
            return Err(Error::RefundTooEarly);
        }
        let lender = loan.terms.lender.clone();
        Ok(finish(&env, &key, loan, Phase::Refunded, &lender))
    }

    pub fn repay(env: Env, loan_id: BytesN<16>, installment: u32) -> Result<Loan, Error> {
        let key = Key::Loan(loan_id);
        let mut loan = load_phase(&env, &key, Phase::Disbursed)?;
        let index = loan.paid_at.len();
        if installment != index + 1 {
            return Err(Error::InvalidInstallment);
        }
        let due = loan
            .terms
            .installments
            .get(index)
            .ok_or(Error::InvalidInstallment)?;
        let total = due
            .principal
            .checked_add(due.interest)
            .ok_or(Error::AmountOverflow)?;
        loan.terms.borrower.require_auth();
        let now = env.ledger().timestamp();
        loan.paid_at.push_back(now);
        if loan.paid_at.len() == loan.terms.installments.len() {
            loan.phase = Phase::Settled;
            loan.settled_at = now;
        }
        let asset: Address = env.storage().instance().get(&Key::Asset).unwrap();
        env.storage().persistent().set(&key, &loan);
        keep_alive(&env, &key);
        token::Client::new(&env, &asset).transfer(&loan.terms.borrower, &loan.terms.lender, &total);
        Ok(loan)
    }
}

#[cfg(test)]
mod test;
