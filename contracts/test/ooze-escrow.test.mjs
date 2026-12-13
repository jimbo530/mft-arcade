// Functional test for OozeBattleEscrow.
// Requires: ganache (local chain) + ethers v6.
//
//   npx ganache --server.port 8557 --wallet.deterministic &
//   OOZE_MOCK_BIN=<compiled mock erc20 bytecode path> node test/ooze-escrow.test.mjs
//
// Timeout-eligible paths need a variant compiled with REPORT_TIMEOUT = 0;
// pass its bytecode via OOZE_FAST_BIN. The production build's "too early" /
// "report window open" reverts were verified against the 1-day build.

import { ethers } from 'ethers';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const RPC = process.env.OOZE_RPC || 'http://127.0.0.1:8557';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ebin = fs.readFileSync(path.join(HERE, '..', process.env.OOZE_FAST_BIN || 'creation-bytecode.txt'), 'utf8').trim();
const eabi = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'OozeBattleEscrow.abi.json'), 'utf8'));

const MOCK_ABI = [
  'function mint(address,uint256)', 'function approve(address,uint256) returns (bool)',
  'function transfer(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)',
];
const MOCK_BIN = process.env.OOZE_MOCK_BIN;
if (!MOCK_BIN) { console.error('Set OOZE_MOCK_BIN to compiled mock ERC-20 bytecode'); process.exit(2); }

const p = new ethers.JsonRpcProvider(RPC);
const [s1, s2, sd] = await Promise.all([p.getSigner(0), p.getSigner(1), p.getSigner(2)]);
const GAS = { gasLimit: 5_000_000 };
const ok = [], bad = [];
const t = (n, c) => c ? ok.push(n) : bad.push(n);

const T = await (await new ethers.ContractFactory(MOCK_ABI, '0x' + fs.readFileSync(MOCK_BIN, 'utf8').trim(), sd).deploy(GAS)).waitForDeployment();
const E = await (await new ethers.ContractFactory(eabi, ebin, sd).deploy(await T.getAddress(), GAS)).waitForDeployment();
const eA = await E.getAddress(), [p1, p2] = [s1.address, s2.address];
const w = ethers.parseUnits('100', 18), W = ethers.parseUnits('1000', 18);
await (await T.mint(p1, W, GAS)).wait(); await (await T.mint(p2, W, GAS)).wait();
const mk = async () => {
  await (await T.connect(s1).approve(eA, w, GAS)).wait();
  await (await T.connect(s2).approve(eA, w, GAS)).wait();
  await (await E.connect(s1).createGame(w, GAS)).wait();
  const g = (await E.nextGameId()) - 1n;
  await (await E.connect(s2).joinGame(g, GAS)).wait();
  return g;
};

// agreement -> payout
let g = await mk();
await (await E.connect(s2).reportWinner(g, p1, GAS)).wait();
await (await E.connect(s1).reportWinner(g, p1, GAS)).wait();
t('winner payout', (await T.balanceOf(p1)) === W + w);
t('loser stake gone', (await T.balanceOf(p2)) === W - w);
t('game settled', (await E.getGame(g))[3] === 2n);

// dispute -> refund both
g = await mk();
await (await E.connect(s1).reportWinner(g, p1, GAS)).wait();
await (await E.connect(s2).reportWinner(g, p2, GAS)).wait();
t('dispute refunds p1', (await T.balanceOf(p1)) === W + w);
t('dispute refunds p2', (await T.balanceOf(p2)) === W - w);

// cancel unjoined -> refund creator
await (await T.connect(s1).approve(eA, w, GAS)).wait();
await (await E.connect(s1).createGame(w, GAS)).wait();
g = (await E.nextGameId()) - 1n;
await (await E.connect(s1).cancelGame(g, GAS)).wait();
t('cancel refunds creator', (await T.balanceOf(p1)) === W + w);

if (process.env.OOZE_FAST_BIN) {
  g = await mk();
  await (await E.connect(s1).reportWinner(g, p1, GAS)).wait();
  await (await E.connect(s1).claimTimeout(g, GAS)).wait();
  t('lone report timeout pays p1', (await T.balanceOf(p1)) === W + w);

  g = await mk();
  await (await E.connect(s2).claimTimeout(g, GAS)).wait();
  t('no-report timeout refunds p1', (await T.balanceOf(p1)) === W + w);
  t('no-report timeout refunds p2', (await T.balanceOf(p2)) === W - w);
}

// negative paths
g = await mk();
try { await (await E.connect(sd).claimTimeout(g, GAS)).wait(); bad.push('nonplayer claim allowed'); } catch { ok.push('nonplayer claim reverts'); }
await (await E.connect(s1).reportWinner(g, p1, GAS)).wait();
try { await (await E.connect(s1).reportWinner(g, p1, GAS)).wait(); bad.push('double report allowed'); } catch { ok.push('double report reverts'); }
try { await (await E.connect(sd).reportWinner(g, p1, GAS)).wait(); bad.push('nonplayer report allowed'); } catch { ok.push('nonplayer report reverts'); }
try { await (await E.connect(s1).createGame(0n, GAS)).wait(); bad.push('zero wager allowed'); } catch { ok.push('zero wager reverts'); }

console.log('\nPASS:', ok.length, '—', ok.join(' | '));
if (bad.length) { console.log('FAIL:', bad.join(', ')); process.exit(1); }
