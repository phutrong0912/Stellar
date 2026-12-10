#![cfg(test)]

use super::*;
use soroban_sdk::testutils::{Address as _, EnvTestConfig, Ledger as _};

fn sample(env: &Env, version: u32) -> Attestation {
    Attestation {
        band: 1,
        commitment: BytesN::from_array(env, &[7; 32]),
        expires_at: 10_000,
        max_principal: 10_000_000,
        max_term_months: 3,
        policy_version: 1,
        revoked: false,
        version,
    }
}

#[test]
fn retains_versions_and_revokes_without_erasing_history() {
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    let oracle = Address::generate(&env);
    let wallet = Address::generate(&env);
    let contract = env.register(ReputationRegistryContract, (&oracle,));
    let client = ReputationRegistryContractClient::new(&env, &contract);
    env.mock_all_auths();
    assert_eq!(client.get_current(&wallet), None);
    let first = sample(&env, 1);
    assert_eq!(client.publish(&wallet, &first), first);
    assert!(client.eligible(&wallet, &10_000_000, &3));
    assert!(!client.eligible(&wallet, &10_000_001, &3));
    assert_eq!(
        client.try_publish(&wallet, &first),
        Err(Ok(Error::VersionConflict))
    );
    let second = client.revoke(&wallet, &1);
    assert!(second.revoked);
    assert!(!client.eligible(&wallet, &1, &1));
    assert_eq!(client.get_current(&wallet), Some(second));
    assert_eq!(client.get_version(&wallet, &1), Some(first));
}

#[test]
fn guards_publication_and_expiry() {
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    let oracle = Address::generate(&env);
    let wallet = Address::generate(&env);
    let contract = env.register(ReputationRegistryContract, (&oracle,));
    let client = ReputationRegistryContractClient::new(&env, &contract);
    let item = sample(&env, 1);
    assert!(client.try_publish(&wallet, &item).is_err());
    env.mock_all_auths();
    env.ledger().with_mut(|ledger| ledger.timestamp = 10_000);
    assert_eq!(
        client.try_publish(&wallet, &item),
        Err(Ok(Error::InvalidAttestation))
    );
}
