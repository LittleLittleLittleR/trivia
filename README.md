# Trivia Showdown

A live, buzzer-round trivia game for people playing together. One screen is the **host**: it shows a
5x5 board and types out each question. Everyone else joins from their own phone or laptop with a
4-character code, and their screen becomes a **buzzer**.

It is made for game nights, youth groups, classrooms and team socials, whether you share a room or a
video call. Players need no account or app, you can swap in your own questions by editing one file,
and the server decides who buzzed first so nobody has to argue about it.

![Host board with two players, their scores, five categories and point values from 100 to 500](docs/images/host-board.png)

The web client is at **<https://trivia-two-red.vercel.app>**. A game also needs the separate game
server to be running. If **Host a New Game** does nothing there, [run it locally](#run-it-locally) instead.

**Contents:** [How to play](#how-to-play) ·
[Run it locally](#run-it-locally) ·
[Add your own questions](#add-your-own-questions) ·
[How it works](#how-it-works) ·
[Developing](#developing) ·
[Deploying](#deploying) ·
[Limitations](#limitations-and-workarounds)

## How to play

You need one host screen that everyone can see (a TV, projector or screen share) and one device per
player. The host runs the game and does not play.

### Set up a game

1. **Host:** open the site and click **Host a New Game**. The top of the page shows the web address
   and the lobby code.
2. **Players:** open the same address, enter the code and a name, and click **Join Game**. Names must
   be different. You can also send players straight to `/player/CODE`.
3. **Host:** click **Start Game** once everyone is in. Nobody can join after this. The server picks a
   random player to choose first.

> Keep the host page's own web address private, because it gives control of the game. Share only the
> code or the `/player/CODE` link. If you share your screen, hide the address bar.

### Play a round

1. The player whose turn it is says a category and point value out loud. The host clicks that square.
2. After a 3-second countdown, the question types itself out on the host screen and the buzzers turn
   green.
3. The first player to buzz stops the typing and says their answer out loud.
4. The host **types what the player said** and clicks **Submit Guess**. The server compares it with
   the stored answers:
   - **Right:** the player gets the points, and the full question and answer appear.
   - **Wrong:** the player loses no points but cannot buzz again on this question. The typing carries
     on and the other players can buzz. Once everyone has missed, the answer appears.
5. If nobody wants to buzz, the host clicks **No buzz — reveal answer**. There is no time limit.
6. The host clicks **Continue** to return to the board. Whoever got it right picks next. If nobody
   did, the turn passes to the next player.

![Host screen after Bob buzzes, with the typed guess "Damascus" and the Submit Guess button](docs/images/host-judging.png)

When the board is empty, read out the scores **before** clicking **End Game**. There is no results
screen, and ending the game sends everyone back to the home page.

### What the buzzer colours mean

<img src="docs/images/player-buzzer.png" alt="Player screen with a large green BUZZ! button" width="220" align="right">

| Buzzer | Meaning |
| --- | --- |
| Green, **BUZZ!** | You can buzz now |
| Yellow, **ANSWERING** | You were first, so tell the host your answer |
| Grey-purple, **WAIT** | Someone else is answering |
| Red, **WAIT** | Buzzing is closed: no question is open, or you already missed this one |

### Tips for the host

- **Spelling matters.** Only capitals, punctuation and extra spaces are forgiven, so check the text
  before you submit. A guess cannot be undone.
- **Keep your own list of answers nearby.** The host screen hides the answer until the question is
  over. If a player is right but words it differently, type the stored wording.
- **If a player buzzes and then has no answer,** type anything wrong, such as `pass`, to move on.

<br clear="right">

## Run it locally

You need [Node.js](https://nodejs.org/) 18.17 or newer, npm and Git.

```bash
git clone https://github.com/LittleLittleLittleR/trivia.git
cd trivia
```

Start the server and the client in **two terminals**, both from the `trivia` folder:

```bash
# Terminal 1: game server on http://localhost:4000
cd server
npm install
npm run dev
```

```bash
# Terminal 2: web client on http://localhost:3000
cd client
npm install
npm run dev
```

Open <http://localhost:3000> and host a game. To try it alone, open more tabs and join as players.

### Play from other devices on your network

1. Find your computer's local IP address, and create `client/.env.local` with it:

   ```
   NEXT_PUBLIC_SERVER_URL=http://YOUR_LOCAL_IP:4000
   ```

2. Stop and restart the client.
3. Open `http://YOUR_LOCAL_IP:3000` on every device, including the host.

If other devices cannot connect, check that your firewall allows ports 3000 and 4000.

### Settings

Both are optional when you run locally.

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SERVER_URL` | client | `http://localhost:4000` | Where the browser finds the game server |
| `PORT` | server | `4000` | Port the game server listens on |

## Add your own questions

All questions live in [`server/src/questions.ts`](server/src/questions.ts). The repo comes with a
complete **Bible-themed** set: five categories, one with a Chinese name, and 25 questions in English.
Play it as it is, or replace it with your own.

Each question has a `text` and an `answer`. Use a list when more than one answer is right:

```ts
{
  name: "Capital Cities", // each category needs a different name
  questions: {
    100: { text: "What is the capital of France?", answer: "Paris" },
    200: { text: "What is the capital of the USA?", answer: ["Washington DC", "Washington"] },
    // ...300, 400 and 500
  },
},
```

Keep **exactly 5 categories**, each with **100, 200, 300, 400 and 500**.

### How answers are matched

The server lowercases the guess and the stored answer, removes punctuation and tidies spaces. After
that they must be **identical**. There is no typo tolerance or partial matching.

| Stored answer | Accepted | Not accepted |
| --- | --- | --- |
| `"Jordan"` | `jordan`, `JORDAN!` | `the Jordan`, `Jordan River` |
| `"7"` | `7` | `seven` |
| `["70", "72"]` | `70` or `72` | `70 or 72` |

So **list every wording you would accept**, for example `["Jordan", "Jordan River", "The Jordan"]`
or `["7", "seven"]`. Write answers with plain English letters and digits only. Accented letters and
other scripts are removed before comparing, so they cannot be checked properly. Question text and
category names can use any script.

After editing, run `npm run build` in `server/` to catch syntax errors and missing point values. It
does not check the number of categories or duplicate names. The development server restarts when you
save, which **ends any game in progress**.

## How it works

```mermaid
flowchart LR
    H["Host browser"] <-->|Socket.io| S["Game server<br/>Express + Socket.io"]
    P["Player browsers"] <-->|Socket.io| S
    Q["questions.ts"] --> S
    S --- M[("Lobbies in memory")]
    C["Web client<br/>Next.js"] -->|serves pages| H
    C -->|serves pages| P
```

- **The server owns the game.** It holds lobbies, scores, timers and answers in memory. There is no
  database.
- **Browsers only display it.** They send actions such as `buzz`. After each change, the server sends
  every connected browser a fresh `state` to draw.
- **Host and players get different states.** The host gets the board and question. Players get
  scores and their buzzer state, but never the question or answer.

Every lobby is always in one of six phases:

```mermaid
stateDiagram-v2
    [*] --> LOBBY
    LOBBY --> BOARD: host starts
    BOARD --> COUNTDOWN: host picks a square
    COUNTDOWN --> REVEALING: 3 seconds pass
    REVEALING --> BUZZED: a player buzzes
    BUZZED --> REVEALING: wrong, others can still try
    BUZZED --> REVEAL_ANSWER: right, or everyone has missed
    REVEALING --> REVEAL_ANSWER: host reveals the answer
    REVEAL_ANSWER --> BOARD: host continues
```

### Socket events

| Sent by | Event | What it does |
| --- | --- | --- |
| Home page | `create_lobby` | Creates a lobby and returns its code and host link details |
| Home page | `get_lobby_info` | Lists a lobby's players, used to check for a taken name |
| Home or player page | `join_lobby` | Adds a player before the game starts |
| Host | `host_join` | Connects the host page to its lobby, including after a refresh or a dropped connection |
| Host | `start_game` | Opens the board and picks a random first player |
| Host | `select_cell` | Opens a question and starts the countdown |
| Host | `submit_guess` | Checks the typed guess and updates the score |
| Host | `force_reveal` | Ends the question and shows the answer |
| Host | `continue_to_board` | Returns to the board and sets who picks next |
| Host | `end_game` | Closes the lobby for everyone |
| Player | `player_rejoin` | Reconnects a player after a refresh or a dropped connection |
| Player | `buzz` | Buzzes in |
| Player | `leave_game` | Removes the player and their score |
| Server | `state` | Sends the latest view of the game to the host or a player |
| Server | `game_ended` | Tells everyone to return to the home page |

## Developing

The project is TypeScript throughout: Express and Socket.io on the server, Next.js 14 and React 18 on
the client.

```
server/src/
  index.ts          Game rules, timers and all socket events
  questions.ts      Categories, questions and accepted answers
  types.ts          Lobby state, and the views sent to browsers
server/test/        Server tests
client/
  pages/index.tsx          Home page: host or join
  pages/host/[code].tsx    Host screen
  pages/player/[code].tsx  Player buzzer
  lib/socket.ts            The one shared connection per browser tab
  lib/types.ts             Copy of the view types used by the pages
  styles/globals.css       All styling
  test/                    Test for the rejoin helper
```

Where to make common changes:

| To change | Edit |
| --- | --- |
| Typing speed or countdown length | `REVEAL_MS_PER_CHAR` and `COUNTDOWN_SECONDS` in `server/src/index.ts` |
| How answers are matched | `normalize` and `isCorrectGuess` in `server/src/index.ts` |
| What the host or players can see | `hostView` or `playerView` in `server/src/index.ts`, and **both** `types.ts` files |
| Colours and layout | `client/styles/globals.css` |

### Check your changes

Before you commit, run the tests and build both parts, which also type-checks them. The tests cover
rejoining and how the server handles bad requests, not the whole game. Stop the development client
first, because it shares the `.next` folder with the build.

```bash
# From the trivia folder
(cd server && npm test)    # builds the server first
(cd client && npm test && npm run build)
```

`npm run dev` in `server/` does not type-check, so a running server does not mean the types are right.

Then play a short game with a host and two player tabs, and check that:

- [ ] a right guess adds points and that player picks next
- [ ] a wrong guess locks out only that player, and the other can still buzz
- [ ] when both players miss, the answer appears and the turn passes on
- [ ] refreshing the host or a player mid-question brings them back
- [ ] so does turning a player's Wi-Fi off and on again

## Deploying

Deploy the server first, because the client needs its address.

**1. Server**, on a host that runs a long-lived Node process, such as Render, Railway or Fly.io. It
cannot run as a Vercel serverless function, since it keeps connections and games open in memory. On
Render:

- Create a **Web Service** from this repo, with root directory `server`.
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Use a **single instance**, because instances would not share lobbies.

Open the server's address to check it. You should see `Trivia server is running.`

**2. Client**, on Vercel:

- Import the repo, with root directory `client`.
- Set `NEXT_PUBLIC_SERVER_URL` to the server's `https://` address.
- Deploy. The address is built into the client, so **redeploy if you change it**.

Then host a game on the deployed site and join from a phone to confirm the two parts can talk.

## Limitations and workarounds

| Limitation | What to do |
| --- | --- |
| A dropped connection can take up to 45 seconds to be noticed. The page then shows **Connection lost** and rejoins by itself, with scores and progress kept. | Wait a moment, or **refresh the page** to rejoin at once. |
| A player can only return in the **same browser tab**. | Keep the tab open until the game ends. |
| The host needs the original host page to return. | Keep the host tab open, or save its address somewhere private. |
| Games are lost if the server restarts or is redeployed. | Do not deploy or edit server files during a game. |
| Nobody can join once the game has started. | Wait for everyone before clicking **Start Game**. |
| Scores cannot be edited, and there is no undo or results screen. | Keep a note of any corrections, and read out the scores before ending. |
| Every lobby on a server uses the same question set. | Edit `questions.ts` and restart the server between games. |
