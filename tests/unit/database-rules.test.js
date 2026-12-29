import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 1. Protected behavior: the database rules let only invited accounts start a vault, while existing vaults
 *    stay readable and writable for their owner.
 * 2. Regression target: rules that lock out existing users, or accept a wrong, inactive or empty code.
 * 3. Overlap: enterprise-security-hardening only looks at the text of other rules; this runs them.
 * 4. Production footprint: none, it reads database.rules.json.
 */
const { rules } = JSON.parse(fs.readFileSync('database.rules.json', 'utf8').replace(/^\s*\/\/.*$/gm, ''));

/** The part of Firebase's RuleDataSnapshot that the rules use. */
const snapshot = (value) => ({
  val: () => value ?? null,
  exists: () => value !== undefined && value !== null,
  isString: () => typeof value === 'string',
  hasChildren: () => value !== null && typeof value === 'object',
  child: (path) => snapshot(path.split('/').filter(Boolean).reduce((node, key) => node?.[key], value)),
});

const allows = (rule, uid, { root, data, newData, code: $code }) => {
  const source = rule.replaceAll('.matches(', '.match(');
  try {
    return Boolean(new Function('auth', '$uid', '$code', 'root', 'data', 'newData', `return ${source}`)(
      uid && { uid }, 'anna', $code, snapshot(root), snapshot(data), snapshot(newData)
    ));
  } catch { return false; } // Firebase refuses when a rule fails
};

const root = { invite_codes: { 'GOOD-CODE': true, 'WORD-CODE': 'active', 'NOTE-CODE': { active: true, for: 'Ben' }, 'OLD-CODE': { active: false }, 'OFF-CODE': false } };
/** `owner` is the account that used the code before. */
const take = (code, uid, owner, newOwner = uid) => {
  const at = { root, data: owner, newData: newOwner, code };
  return allows(rules.invite_uses.$code['.write'], uid, at) && allows(rules.invite_uses.$code['.validate'], uid, at);
};
const join = (code, { uid = 'anna', data, owner } = {}) => {
  const node = rules.members.$uid;
  const isTaken = typeof code === 'string' && !code.includes('/') && take(code, uid, owner);
  const at = { root: { ...root, invite_uses: { [code]: isTaken ? uid : owner } }, data, newData: code };
  return allows(node['.write'], uid, at) && (code === null || allows(node['.validate'], uid, at));
};
const saveVault = (uid, data, members, { blocked, newData = { vault: {} } } = {}) =>
  allows(rules.users.$uid['.write'], uid, { root: { ...root, members, blocked }, data, newData });

describe('Database rules for invited accounts', () => {
  it('accepts only existing, active codes', () => {
    for (const code of ['GOOD-CODE', 'WORD-CODE', 'NOTE-CODE']) expect(join(code), code).toBe(true);
    for (const code of ['ETIENNE-BETA', 'OLD-CODE', 'OFF-CODE', '', '/', 'NOTE-CODE/active', true, { a: 1 }]) expect(join(code), String(code)).toBe(false);
  });

  it('lets an account join once, only for itself, and leave again', () => {
    expect(join('GOOD-CODE', { uid: 'ben' })).toBe(false);
    expect(join('GOOD-CODE', { uid: null })).toBe(false);
    expect(join('GOOD-CODE', { data: 'WORD-CODE' })).toBe(false);
    expect(join(null, { data: 'GOOD-CODE' })).toBe(true);
  });

  it('gives every code to one account only', () => {
    expect(take('GOOD-CODE', 'anna')).toBe(true);
    expect(take('GOOD-CODE', 'anna', 'anna')).toBe(true); // a second try after a lost answer
    expect(take('GOOD-CODE', 'anna', 'ben')).toBe(false);
    expect(take('GOOD-CODE', 'anna', undefined, 'ben')).toBe(false);
    expect(take('GOOD-CODE', 'anna', 'anna', null)).toBe(false); // never free again
    expect(take('GOOD-CODE', null, undefined, 'anna')).toBe(false);
    expect(join('GOOD-CODE', { owner: 'ben' })).toBe(false);
  });

  it('stops a blocked account from saving, but not from deleting its vault', () => {
    const blocked = { anna: true };
    expect(saveVault('anna', { vault_meta: {} }, { anna: 'GOOD-CODE' }, { blocked })).toBe(false);
    expect(saveVault('anna', { vault_meta: {} }, { anna: 'GOOD-CODE' }, { blocked, newData: null })).toBe(true);
    expect(saveVault('anna', { vault_meta: {} }, undefined, { blocked: { ben: true } })).toBe(true);
    expect([rules.blocked['.read'], rules.blocked['.write']]).toEqual([false, false]);
  });

  it('starts a vault only for a member, and never locks out one that exists', () => {
    expect(saveVault('anna', undefined, undefined)).toBe(false);
    expect(saveVault('anna', undefined, { ben: 'GOOD-CODE' })).toBe(false);
    expect(saveVault('anna', undefined, { anna: 'GOOD-CODE' })).toBe(true);
    expect(saveVault('anna', { vault_meta: {} }, undefined)).toBe(true);
    expect(saveVault('ben', { vault_meta: {} }, { ben: 'GOOD-CODE' })).toBe(false);
    expect(allows(rules.users.$uid['.read'], 'anna', { root })).toBe(true);
    expect(allows(rules.users.$uid['.read'], 'ben', { root })).toBe(false);
  });

  it('never lists the invite codes', () => {
    expect(rules['.read']).toBeUndefined();
    expect(rules.invite_codes['.read']).toBeUndefined();
    expect(rules.members['.read']).toBeUndefined();
  });

  it('leaves no other place where an account without an invite can store data', () => {
    const open = Object.entries(rules).filter(([, node]) => [node, ...Object.values(node)].some((part) => part?.['.write']));
    expect(open.map(([name]) => name).sort()).toEqual(['invite_uses', 'members', 'users']);
  });
});
