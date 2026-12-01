#![cfg(test)]

use super::*;
use soroban_sdk::{Env, String};

#[test]
fn returns_contract_version() {
    let env = Env::default();
    let contract_id = env.register(LoanEscrowContract, ());
    let client = LoanEscrowContractClient::new(&env, &contract_id);

    assert_eq!(client.version(), String::from_str(&env, "escrow-0.1.0-p01"));
}
