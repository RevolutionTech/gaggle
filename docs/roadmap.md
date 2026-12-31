# Roadmap

1. **Foundation** (deployed): workspace, CI, docs and a page with a live
   socket. _Done when a phone connects at the live URL._
2. **Rooms** (done): create, join by code or QR, lobby, host controls and seat recovery.
   _Done when a locked phone returns to its seat._
3. **Game contract and Tic-Tac-Toe** (done; Tic-Tac-Toe has since been removed):
   two play, others spectate, then rematch.
   _Done when a full game passes in Playwright and on real phones._
4. **Recovery and limits** (done): save rooms to a Fly volume, rate limits and a
   load test at 256 MB. Matches are saved with a state version per game.
   _Done when a deploy mid-game loses nothing._
5. **Primitives and playground** (code complete, needs testing on real phones): hidden
   information, text, drawing, timers, voting, teams, help pages and keeping the screen
   awake, exercised by a game that is listed only for a host who opened gaggle.cc/?labs.
   _Done when secrecy tests pass and drawing feels good on an iPhone and an Android phone._
6. **Surfwords** (code complete, needs testing on real phones): the first party game.
   Players sort words onto six boards, then secretly try to name each board alike.
   _Done when a group finishes a game on their own phones and wants another._
7. **Turn notifications** (code complete, needs testing on real phones): a player who is not
   looking hears when it is their turn.
   _Done when a locked iPhone and a locked Android phone both get one._
8. **Skipping Stones** (code complete, needs testing on real phones): a competitive game for two.
   Players shift rows and skip stones across a pond of double-sided cards to collect matching
   ones.
   _Done when two people finish a game on their own phones and want another._
9. **Around the Word** (code complete, needs testing on real phones): a competitive spelling
   game. Players spell words that hop between countries to claim and lock letter tiles.
   _Done when a group finishes a game on their own phones and wants another._
10. **Plumped Together** (code complete, needs testing on real phones): a competitive guessing
    game. Players bring an object that fits a secret category, then match everyone else's.
    _Done when a group finishes a game on their own phones and wants another._
11. **Trick Paper Scissors** (code complete, needs testing on real phones): a competitive
    trick-taking game. The suit that beats the led suit is trumps, and whoever wins the most
    tricks scores nothing.
    _Done when a group finishes a game on their own phones and wants another._
12. **North Star** (code complete, needs testing on real phones): a cooperative word game.
    A silent Guide places adjectives and guesses on two spectrums to lead everyone to a word.
    _Done when a group finishes a game on their own phones and wants another._
13. **Tie-ara** (code complete, needs testing on real phones): a competitive auction game.
    Players bid in secret for jewelry, one lot at a time. Tied cards lose value, and unused
    ones gain it.
    _Done when a group finishes a game on their own phones and wants another._
14. **Take a Gander** (code complete, needs testing on real phones): a cooperative word game.
    Players work out the words on their own cartons, which only everyone else can read.
    _Done when a group finishes a game on their own phones and wants another._

## Not planned

Accounts, a database, stats, audience mode, native apps, public matchmaking, a
third-party SDK, multiple servers, or an application-level outbound data limit.
