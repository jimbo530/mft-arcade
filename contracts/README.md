# OozeBattleEscrow

MfT-denominated PvP wager escrow for `games/ooze-battle/online.html`.
Ownerless, feeless, non-upgradable — deployed once, runs forever.

## Rules

- `createGame(wager)` — player 1 stakes `wager` MfT, opens a game.
- `joinGame(gameId)` — player 2 stakes the same `wager`, game becomes active.
- `reportWinner(gameId, winner)` — both players report; agreement pays the
  winner both stakes, disagreement refunds each player their stake.
- `claimTimeout(gameId)` — after `REPORT_TIMEOUT` (1 day): a lone report
  stands and pays the reported winner; if nobody reported, both are refunded.
- `cancelGame(gameId)` — creator withdraws an unjoined game, stake refunded.

Funds can never be stuck: unjoined games are cancelable, disputed games
refund, and either player can settle after the timeout.

## Deploy (founder-gated)

`deploy-calldata.txt` is creation bytecode with the MfT token address
(`0x8FB87d13B40B1A67B22ED1a17e2835fe7e3a9bA3`) already appended. Deploy via
the Base DeployerFactory (`0xCF4357aFdC26fa028e77291CE2F97C9dAF93F75D`)
with `deploy(bytes)` = contents of `deploy-calldata.txt`, or a plain
contract-creation transaction.

After deploy: paste the address into `ESCROW_ADDRESS` in
`games/ooze-battle/online.html` and verify the contract source on Basescan.

## Files

- `OozeBattleEscrow.sol` — source (solc 0.8.39, no optimizer)
- `OozeBattleEscrow.abi.json` — ABI (matches the client interface exactly)
- `creation-bytecode.txt` — init code without constructor args
- `deploy-calldata.txt` — init code + constructor arg (MfT address)
- `test/ooze-escrow.test.mjs` — functional test (18 checks)

## Verified behavior (ganache, mock ERC-20)

- Agreement payout, loser stake forfeited, game marked settled
- Dispute refunds both players
- Lone report pays reported winner after timeout
- No reports refunds both after timeout
- Cancel refunds creator
- Reverts: join settled game, report on canceled game, zero wager,
  non-player claim/report, double report, self-join, non-creator cancel,
  claim before timeout, claim during open report window
