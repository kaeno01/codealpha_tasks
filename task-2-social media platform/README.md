# Gather

A small social media app with profiles, a post feed, comments, likes, and following. Built with Express and plain HTML, CSS, and JavaScript. Data is stored in `data.json`, which the app creates automatically on first start.

## Run in VS Code

1. Install [Node.js](https://nodejs.org/) if it is not already installed.
2. Open this folder (`social-media-platform`) in VS Code.
3. Open **Terminal → New Terminal** and run:

   ```bash
   npm install
   npm start
   ```

4. Visit [http://localhost:3000](http://localhost:3000).

The demo account is Alex Morgan. Actions in this starter app use that account, and changes persist in `data.json` between restarts. To reset the demo, stop the server, delete `data.json`, and run `npm start` again.

## Project files

- `server.js` — Express API and JSON data storage
- `public/index.html` — page structure
- `public/styles.css` — responsive styling
- `public/app.js` — browser interactions
- `package.json` — project configuration
