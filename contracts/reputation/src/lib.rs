#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, Address, BytesN, Env, String,
};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Attestation {
    pub band: u32,
    pub commitment: BytesN<32>,
    pub expires_at: u64,
    pub max_principal: i128,
    pub max_term_months: u32,
    pub policy_version: u32,
    pub revoked: bool,
    pub version: u32,
}

#[contracttype]
enum Key {
    Oracle,
    Current(Address),
    Version(Address, u32),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    InvalidAttestation = 1,
    VersionConflict = 2,
    NotActive = 3,
}

#[contract]
pub struct ReputationRegistryContract;

fn keep(env: &Env, key: &Key) {
    let ttl = env.storage().max_ttl();
    env.storage().persistent().extend_ttl(key, ttl / 2, ttl);
    env.storage().instance().extend_ttl(ttl / 2, ttl);
}

fn save(env: &Env, wallet: Address, attestation: &Attestation) {
    let current = Key::Current(wallet.clone());
    let version = Key::Version(wallet, attestation.version);
    let storage = env.storage().persistent();
    storage.set(&current, &attestation.version);
    storage.set(&version, attestation);
    keep(env, &current);
    keep(env, &version);
}

#[contractimpl]
impl ReputationRegistryContract {
    pub fn __constructor(env: Env, oracle: Address) {
        env.storage().instance().set(&Key::Oracle, &oracle);
    }

    pub fn version(env: Env) -> String {
        String::from_str(&env, "p2p-reputation-v1")
    }

    pub fn oracle(env: Env) -> Address {
        env.storage().instance().get(&Key::Oracle).unwrap()
    }

    pub fn publish(
        env: Env,
        wallet: Address,
        attestation: Attestation,
    ) -> Result<Attestation, Error> {
        Self::oracle(env.clone()).require_auth();
        if attestation.expires_at <= env.ledger().timestamp()
            || attestation.policy_version != 1
            || attestation.revoked
            || !(1..=4).contains(&attestation.band)
            || attestation.max_term_months > 6
            || attestation.max_principal < 0
            || (attestation.max_term_months == 0) != (attestation.max_principal == 0)
            || (attestation.band == 4 && attestation.max_principal != 0)
        {
            return Err(Error::InvalidAttestation);
        }
        let current: u32 = env
            .storage()
            .persistent()
            .get(&Key::Current(wallet.clone()))
            .unwrap_or(0);
        if current.checked_add(1) != Some(attestation.version) {
            return Err(Error::VersionConflict);
        }
        save(&env, wallet, &attestation);
        Ok(attestation)
    }

    pub fn revoke(env: Env, wallet: Address, expected_version: u32) -> Result<Attestation, Error> {
        Self::oracle(env.clone()).require_auth();
        let mut item = Self::get_current(env.clone(), wallet.clone()).ok_or(Error::NotActive)?;
        if item.version != expected_version {
            return Err(Error::VersionConflict);
        }
        if item.revoked {
            return Err(Error::NotActive);
        }
        item.version = item.version.checked_add(1).ok_or(Error::VersionConflict)?;
        item.revoked = true;
        save(&env, wallet, &item);
        Ok(item)
    }

    pub fn get_current(env: Env, wallet: Address) -> Option<Attestation> {
        let key = Key::Current(wallet.clone());
        let version: u32 = env.storage().persistent().get(&key)?;
        keep(&env, &key);
        Self::get_version(env, wallet, version)
    }

    pub fn get_version(env: Env, wallet: Address, version: u32) -> Option<Attestation> {
        let key = Key::Version(wallet, version);
        let item = env.storage().persistent().get(&key)?;
        keep(&env, &key);
        Some(item)
    }

    pub fn eligible(env: Env, wallet: Address, principal: i128, term_months: u32) -> bool {
        let now = env.ledger().timestamp();
        Self::get_current(env, wallet).is_some_and(|item| {
            !item.revoked
                && item.band == 1
                && item.policy_version == 1
                && item.expires_at > now
                && principal > 0
                && principal <= item.max_principal
                && term_months > 0
                && term_months <= item.max_term_months
        })
    }

    pub fn rotate_oracle(env: Env, new_address: Address) {
        Self::oracle(env.clone()).require_auth();
        new_address.require_auth();
        env.storage().instance().set(&Key::Oracle, &new_address);
    }
}

#[cfg(test)]
mod test;
