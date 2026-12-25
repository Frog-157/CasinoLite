# Casino Lite

[**Play the live demo**](https://casino-lite-blackjack-club.frog157.chatgpt.site) · [Run locally](#run-locally) · [Explore the code](#where-to-look-in-the-code)

Casino Lite is a single-player 3D blackjack game. Three.js renders the table, animates the dealer’s hand, and moves the chips to the winner. A JavaScript game server shuffles six decks, checks each move, and settles every bet. The dealer stands on all 17s, including soft 17. All chips are virtual and have no cash value.

**Try a hand.** Select **Learn to play** to watch the dealer match your chips, deal the cards, and settle a payout. The tutorial leaves your balance untouched. Open the **Classic** menu to switch to **Practice** for coaching or try one of three short challenges.

Use touch, mouse, or the keyboard. Press **Space** to deal, **H** to hit, **S** to stand, **D** to double, or **P** to split a pair.

## Run locally

Use **Node.js 24** or newer. The game includes its browser dependencies and uses Node’s built-in SQLite support. You can start it without installing packages or creating a cloud account.

```sh
git clone https://github.com/Frog-157/CasinoLite.git
cd CasinoLite
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). If you downloaded the ZIP, run `npm start` from the extracted folder. Press **Ctrl+C** to stop the server.

### How local play stays separate

The hosted demo uses a Cloudflare Worker and D1. This copy runs the game logic through a TypeScript server on the loopback interface (`127.0.0.1`). It creates a fresh SQLite database in `.data/casino.sqlite` and uses a guest cookie to resume hands in the same browser.

The browser sends moves to `/api/table` on the local server. A Content Security Policy limits network requests to that origin. The artwork, fonts, Three.js library, and audio are bundled with the game. Opening the live demo link above starts a separate session on the hosted site.

The repository contains the database schema. Your local saves stay in the ignored `.data/` directory. Hosting credentials, deployment settings, and live player records are excluded.

## Why the dealer’s card stays on the server

During testing, I drew the five of clubs twice. That’s possible with six decks, but it got me wondering whether a player could use browser developer tools to see the dealer’s hidden card.

Turning a 3D card face down only changes how it looks. If the server sent the rank and suit, the player could still read them in the network response. Casino Lite sends a placeholder for the dealer’s second card while the player can still act. It also calculates the displayed dealer score from the upcard alone.

| What the browser receives | Example from a test hand |
| --- | --- |
| Dealer’s second card during the player’s turn | `{"id":"d1"}` |
| Same card after the player stands | `{"id":"d1","rank":"8","suit":"C"}` |
| Undealt cards | Omitted from both responses |

One regression test changes both the hidden card and the remaining deck, then checks that the two public game states are identical.

## What happens when you hit

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Game server
    participant D as Database
    B->>W: Hit with the last seen revision
    W->>D: Read saved hand
    D-->>W: Current hand and revision
    W->>W: Validate move and draw a card
    W->>D: Save only if the revision still matches
    alt Move accepted
        D-->>W: Saved
        W-->>B: Visible cards and animation steps
    else Another tab moved first
        D-->>W: Revision changed
        W-->>B: Return the latest saved hand
    end
```

Each saved hand has a revision ID that changes with every accepted move. If two tabs act on the same revision, only one move takes effect. If the connection drops, the browser asks for the latest saved hand when it reconnects.

## Testing

Run `npm test` from the project root. The 62 automated tests use local fixtures and temporary databases, so running them leaves your saved game untouched.

- **Chip accounting.** Simulate 5,000 rounds and check balances across reloads.
- **Concurrent play.** Run 1,000 requests across 100 local test tables and check that histories stay separate.
- **Payouts.** Check split hands, doubles, ties, and 3-to-2 blackjack payouts, including a $37.50 profit on a $25 blackjack.
- **Presentation.** Verify that chip animations match the result and that the music resumes after the tab returns to the foreground.
- **Local server.** Check asset delivery, the same-origin policy, guest saves across restarts, and rejection of cross-site and oversized requests.

## Where to look in the code

| File | What it does |
| --- | --- |
| [server/blackjack.js](server/blackjack.js) | Shuffles and deals cards, calculates payouts, and builds the visible game state. |
| [server/table.js](server/table.js) | Validates actions and prevents two tabs from playing the same turn. |
| [server/local.ts](server/local.ts) | Serves game assets and connects the browser to the guest API. |
| [server/sqlite.js](server/sqlite.js) | Creates the local database and runs the same SQL queries as the hosted game. |
| [public/play/table.js](public/play/table.js) | Renders the 3D table and animates cards. |
| [public/play/wagers.js](public/play/wagers.js) | Tracks chip placement and payout animations. |
| [art-tools/](art-tools/) | Contains the optional scripts for building the glove mesh and court artwork. |

## Credits

The game uses [Three.js](public/play/vendor/THREE-LICENSE.txt), [Cinzel](public/play/vendor/CINZEL-LICENSE.txt), and [Manrope](public/play/vendor/MANROPE-LICENSE.txt). The [court artwork](public/play/court/CC0.txt) adapts [Adrian Kennard’s playing cards](https://www.me.uk/cards/) via [@letele/playing-cards](https://www.npmjs.com/package/@letele/playing-cards).

OpenAI Codex assisted with development. Sound generated the original lounge track *Velvet Ace* and the casino ambience.
