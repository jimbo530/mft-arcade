# MfT Arcade

**Play-for-impact gaming portal on Base.** A collection of lightweight, pure-client HTML5 games
powered by $MfT. No build step, no backend — every game is static files you can open in a browser.

> Portal: https://tasern.quest/ — Network: Base (chain 8453)

## Games

| Game | Folder | Modes | Wager | Status |
|------|--------|-------|-------|--------|
| **Ooze Battle** | [`games/ooze-battle/`](./games/ooze-battle/) | campaign · online-pvp | yes | live |
| **Spore Runner** | [`games/spore-runner/`](./games/spore-runner/) | endless | no | live |
| **POOP Catcher** | [`games/poop-catcher/`](./games/poop-catcher/) | endless | no | live |
| **Reactor Defense** | [`games/reactor-defense/`](./games/reactor-defense/) | endless | no | live |

- **Ooze Battle** — fantasy puzzle battle: match oozes, chain combos, bury your opponent.
  Campaign plus online PvP with wagers.
- **Spore Runner** — endless runner through the mycelium forest: collect spores, dodge
  obstacles, grab golden mushrooms.
- **POOP Catcher** — catch falling POOP tokens in your basket; build combos for a 2x multiplier.
- **Reactor Defense** — tower defense: place mushroom turrets to stop ruggers from draining the
  reactor.

The portal (`index.html`) also links out to **Baselings** (a tamagotchi-meets-DeFi pet game) which
lives at its own site: https://tasern.quest/baseling/.

## Run it locally

No build step. Open `index.html` in a browser, or serve the directory:

```bash
npx serve .
```

Each game under `games/<id>/` is self-contained and can also be opened directly.

## Wallet / NFT gate

`js/wallet.js` is a shared module for connecting a Base wallet and gating access by NFT
ownership. It uses the **public Base RPC** (`https://mainnet.base.org`) by default, so there is
no secret in source. For a private endpoint, set `BASE_RPC` to your own domain-locked RPC URL —
any key shipped to the browser is public at runtime and must be domain-restricted at the provider.

The arcade reads `arcade.json` to know which Base NFT collections grant access and which games
are registered. All listed contract addresses are public on-chain collections.

## Adding a game

1. Drop game files under `games/<your-game-id>/`.
2. Add an entry to `arcade.json` with `id`, `name`, `description`, `path`, `thumbnail`, `modes`,
   `wager`, `status`.
3. (Optional) Register any new NFT contracts in `arcade.json#nftContracts`.

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md).

## License

MIT — see [LICENSE](./LICENSE).
