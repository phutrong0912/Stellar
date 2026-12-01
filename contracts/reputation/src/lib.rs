#![no_std]
use soroban_sdk::{contract, contractimpl, Env, String};

/// SBT Reputation Registry contract scaffold (P01).
/// Full attestation publish/revoke/read logic will be implemented in P04.
#[contract]
pub struct ReputationRegistryContract;

#[contractimpl]
impl ReputationRegistryContract {
    pub fn version(env: Env) -> String {
        String::from_str(&env, "reputation-0.1.0-p01")
    }
}

#[cfg(test)]
mod test;
