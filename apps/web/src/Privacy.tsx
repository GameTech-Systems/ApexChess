import { CONTACT_EMAIL } from "./contact";

export function Privacy({ onClose }: { onClose?: () => void }) {
  return (
    <section aria-label="Privacy" className="rules">
      <h1>Privacy</h1>
      <p>
        Apex Chess runs in your browser. Accounts are optional, and there are no ads, no analytics,
        and no cookies.
      </p>
      <h2>Offline play</h2>
      <p>
        So the game works without a connection, your browser keeps a copy of the site's files
        (pages, scripts, and images) in its cache through a service worker. It holds no personal
        data, and games against the computer or on one screen stay on your device. Clearing your
        browser's site data removes the copy.
      </p>
      <h2>What is stored</h2>
      <p>
        Setups you save, the time control you last picked for online play, and your unfinished game
        against the computer or on one screen (its setups and moves) are kept in this browser's
        local storage so you can come back to them. The unfinished game is removed when it ends or
        another starts. They stay on this device and are never sent to us. Clearing your browser's
        site data removes them.
      </p>
      <h2>Online games</h2>
      <p>
        When you play online, your locked setup and your moves go to our game server so your
        opponent can see them. The server keeps each room (both setups, the moves, and how the game
        ended) until 7 days after its last move, then deletes it. In a timed game it also keeps each
        player's time left and when the current turn began, so it can run the clock; these go with
        the room. Only a rated game (below) links a room to accounts, and no names are shown outside
        events (below). This browser keeps a random room ticket so you can rejoin after a reload; it
        is removed when you leave the room, or when you leave the page of a finished game.
      </p>
      <h2>Game archive</h2>
      <p>
        When an online game ends, the server also keeps an anonymous copy for setup statistics: the
        rules version, the time control, both setups, the moves, how the game ended (including on
        time), and the day it ended. It holds no clock times, room code, ticket, IP address, or time
        of day, and it names no account. Archived games are kept with no end date, and stay after
        the room is deleted. A game's setups and moves can be close to unique, so someone who knows
        what you played could be recognised by someone who knows that game; treat an archived game
        as pseudonymous, not untraceable. Statistics are published only as totals, never as single
        games. Games that ended before this notice was published were not archived.
      </p>
      <h2>Tournaments</h2>
      <p>
        When you create or join an event, the server keeps the name you give for that event, the
        pairings, and the results. Pick a nickname, not your real name: everyone with the event link
        can see it. The event, with its names, is deleted 7 days after its last game. Event pages
        open only for people who have the link; they are not listed or indexed by search engines.
        This browser keeps a random event ticket for each event you join, so you can come back to
        it. Event games go to the game archive like any other online game, without names or the
        event.
      </p>
      <h2>Accounts</h2>
      <p>
        No email, password, real name, or birth date is asked for. If you create an account, the
        server keeps your handle, the day you made the account, the public key of each passkey (the
        private key stays on your device), a hash of each unused recovery code, and a hash of each
        session's token with its expiry. This browser keeps the session token and your handle until
        you sign out. Signing out deletes that session; expired sessions are deleted daily. Delete
        account deletes your handle, passkeys, recovery codes, sessions, and ratings at once. The
        archive never names an account, so your games stay in it anonymously.
      </p>
      <h2>Ratings</h2>
      <p>
        When you are signed in, quick match sends your session token so the game can be rated. In a
        rated game the room keeps your account id with your seat until the room is deleted. When a
        rated game ends, the server updates your rating for that rule set: it keeps the rating, how
        sure it is, how many rated games you have played, and whether you chose to be listed on the
        leaderboards (below). It keeps no list of your games or opponents.
      </p>
      <h2>Leaderboards</h2>
      <p>
        Your account appears on the public leaderboards only if you turn it on in your account. The
        leaderboards then show your handle, rating, and number of rated games for each rule set
        where your rating has settled; nothing else. Turning it off, or deleting your account,
        removes you at once: the server keeps no copy of past leaderboards. Leaderboard data is
        marked so that it is not indexed by search engines.
      </p>
      <h2>Handle reports</h2>
      <p>
        A report keeps the reported handle, the reason chosen from a list, and the day: not who sent
        it.
      </p>
      <h2>Share links</h2>
      <p>
        A setup or game link is made in your browser and holds the rules version, the setups, the
        moves, and how the game ended, after a # in the address. Browsers do not send that part to a
        server, so the site never receives or stores it. Anyone you give the link to can read what
        is in it. It holds no names, room codes, or tickets. An invitation link to a private room
        holds only the room's code, kept from the server in the same way until you join.
      </p>
      <h2>Limits on requests</h2>
      <p>
        To stop abuse, the game server counts requests from each IP address over about a minute and
        refuses them when there are too many. The count is not stored.
      </p>
      <h2>What is not collected</h2>
      <p>
        Games you play against the computer or on one screen are not sent anywhere. The site is
        served by Cloudflare, which may keep standard server logs (such as IP address) for security
        and operation.
      </p>
      <h2>Contact</h2>
      <p>
        Questions about your data, or a request to delete it, go to{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      {onClose && (
        <button type="button" onClick={onClose}>
          Close
        </button>
      )}
    </section>
  );
}
