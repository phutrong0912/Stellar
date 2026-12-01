#![no_std]
use soroban_sdk::{contract, contractimpl, Env, String};

/// P2P Loan Escrow contract scaffold (P01).
/// Full loan lifecycle (open, fund, accept, repay, refund) will be implemented in P04.
#[contract]
pub struct LoanEscrowContract;

#[contractimpl]
impl LoanEscrowContract {
    pub fn version(env: Env) -> String {
        String::from_str(&env, "escrow-0.1.0-p01")
    }
}

#[cfg(test)]
mod test;
