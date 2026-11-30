# Chess

A complete, playable chess game in a single HTML file. Works locally and on GitHub Pages (HTTPS enables all features).

## Features

- **All chess rules**: piece movement, castling, en passant, pawn promotion
- **Check / checkmate / stalemate detection** with game-over detection
- **Legal move highlighting** — click a piece to see valid moves
- **Move history** with SAN notation
- **Captured pieces** display
- **Responsive board** — works on desktop and mobile
- **No external dependencies** — pure HTML/CSS/JS, no images, no network requests

## Controls

- Click a piece to select it, then click a destination square to move
- Green dots show valid moves; red ring indicates captures
- **New Game** resets the board
- **Flip Board** rotates the perspective

## Launch

Open `index.html` in any modern browser, or serve via HTTP:

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

## GitHub Pages

The site is hosted at https://ritterfalter.github.io/FPS/ — push to the `main` branch to redeploy.
