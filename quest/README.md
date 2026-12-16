# Coffeebreak Meta Quest apps

Bundle checked 17 Dec 2026, Australia/Sydney time.

Web versions are live at https://coffeebreak-quest.netlify.app/<slug>/. All 42 apps share one Netlify site and one `/.well-known/assetlinks.json`.

The TikTok-style app formerly staged as `coffeebreak-tok` is now the slug `coffeebreak` (title Coffeebreak, package `io.coffeebreak.coffeebreak`). `/coffeebreak-tok/` on the live site redirects to `/coffeebreak/`. Do not publish `coffeebreak-tok`.

- `web/<slug>/` — static site files for each app.
- `apks/<slug>.apk` — signed Meta Quest APK, one file per app, named by slug. Attach these 42 files as GitHub release assets. Do not commit the APKs into the git tree if the repo should stay small.
- `listings/<slug>.txt` — store listing text (price US$10). Nothing has been submitted to the Meta Horizon Store.
- The signing keystore and passwords are not in this bundle.

| Slug | App name | Package id | Live URL |
|---|---|---|---|
| psychic-line-real-readers | Coffeebreak Psychic Line - Real Readers | io.coffeebreak.psychiclinerealreaders | https://coffeebreak-quest.netlify.app/psychic-line-real-readers/ |
| psychic-line-ai-readers | Coffeebreak Psychic Line - AI Readers | io.coffeebreak.psychiclineaireaders | https://coffeebreak-quest.netlify.app/psychic-line-ai-readers/ |
| psychic-course | Coffeebreak Psychic Course | io.coffeebreak.psychiccourse | https://coffeebreak-quest.netlify.app/psychic-course/ |
| angel-tarot | Coffeebreak Angel Tarot | io.coffeebreak.angeltarot | https://coffeebreak-quest.netlify.app/angel-tarot/ |
| astrology-chart | Coffeebreak Astrology Chart Maker | io.coffeebreak.astrologychart | https://coffeebreak-quest.netlify.app/astrology-chart/ |
| critter-tarot | Coffeebreak Critter Tarot | io.coffeebreak.crittertarot | https://coffeebreak-quest.netlify.app/critter-tarot/ |
| creature-tarot | Coffeebreak Creature Tarot | io.coffeebreak.creaturetarot | https://coffeebreak-quest.netlify.app/creature-tarot/ |
| mystic-tarot | Coffeebreak Mystic Tarot | io.coffeebreak.mystictarot | https://coffeebreak-quest.netlify.app/mystic-tarot/ |
| tarot | Coffeebreak Tarot | io.coffeebreak.tarot | https://coffeebreak-quest.netlify.app/tarot/ |
| tarot-readings | Coffeebreak Tarot Readings | io.coffeebreak.tarotreadings | https://coffeebreak-quest.netlify.app/tarot-readings/ |
| past-life-reading | Coffeebreak Past Life Reading | io.coffeebreak.pastlifereading | https://coffeebreak-quest.netlify.app/past-life-reading/ |
| palm-reading | Coffeebreak Palm Reading | io.coffeebreak.palmreading | https://coffeebreak-quest.netlify.app/palm-reading/ |
| rune-reading | Coffeebreak Rune Reading | io.coffeebreak.runereading | https://coffeebreak-quest.netlify.app/rune-reading/ |
| angel-dice-oracle | Coffeebreak Connecting with Angels Dice Oracle | io.coffeebreak.angeldiceoracle | https://coffeebreak-quest.netlify.app/angel-dice-oracle/ |
| game-tarot | Coffeebreak Game Tarot | io.coffeebreak.gametarot | https://coffeebreak-quest.netlify.app/game-tarot/ |
| pixie-tarot-flash | Coffeebreak Pixie Tarot Flash | io.coffeebreak.pixietarotflash | https://coffeebreak-quest.netlify.app/pixie-tarot-flash/ |
| game-and-tarot-maker | Coffeebreak Game and Tarot Maker | io.coffeebreak.gameandtarotmaker | https://coffeebreak-quest.netlify.app/game-and-tarot-maker/ |
| ghost-doll-past-life-reading | Coffeebreak Ghost Doll Past Life Reading | io.coffeebreak.ghostdollpastlifereading | https://coffeebreak-quest.netlify.app/ghost-doll-past-life-reading/ |
| karaoke | Coffeebreak Karaoke | io.coffeebreak.karaoke | https://coffeebreak-quest.netlify.app/karaoke/ |
| karaoke-amp | Coffeebreak Karaoke Amp | io.coffeebreak.karaokeamp | https://coffeebreak-quest.netlify.app/karaoke-amp/ |
| beat-tip-karaoke | Coffeebreak Beat Tip Karaoke | io.coffeebreak.beattipkaraoke | https://coffeebreak-quest.netlify.app/beat-tip-karaoke/ |
| hymns-karaoke | Coffeebreak Hymns Karaoke | io.coffeebreak.hymnskaraoke | https://coffeebreak-quest.netlify.app/hymns-karaoke/ |
| karaoke-12000-tools | Coffeebreak Karaoke 12,000 Tools | io.coffeebreak.karaoke12000tools | https://coffeebreak-quest.netlify.app/karaoke-12000-tools/ |
| kids-singing-school | Coffeebreak Kids Singing School | io.coffeebreak.kidssingingschool | https://coffeebreak-quest.netlify.app/kids-singing-school/ |
| dog-racing-vr | Coffeebreak Dog Racing VR | io.coffeebreak.dogracingvr | https://coffeebreak-quest.netlify.app/dog-racing-vr/ |
| vr-helicopter | Coffeebreak VR Helicopter | io.coffeebreak.vrhelicopter | https://coffeebreak-quest.netlify.app/vr-helicopter/ |
| vr-bowling | Coffeebreak VR Bowling Arcade | io.coffeebreak.vrbowling | https://coffeebreak-quest.netlify.app/vr-bowling/ |
| vr-footy | Coffeebreak VR Footy | io.coffeebreak.vrfooty | https://coffeebreak-quest.netlify.app/vr-footy/ |
| titanic-vr-cruise | Coffeebreak Titanic VR Cruise | io.coffeebreak.titanicvrcruise | https://coffeebreak-quest.netlify.app/titanic-vr-cruise/ |
| alice-vr-maze | Coffeebreak Alice in Wonderland VR Maze | io.coffeebreak.alicevrmaze | https://coffeebreak-quest.netlify.app/alice-vr-maze/ |
| alice-haunted-house | Coffeebreak Alice: Haunted House | io.coffeebreak.alicehauntedhouse | https://songwriterkaz.github.io/coffeebreak/apps/alice-haunted-house/ |
| vr-snack-vending | Coffeebreak VR Snack Vending | io.coffeebreak.vrsnackvending | https://coffeebreak-quest.netlify.app/vr-snack-vending/ |
| mansion-vr | Coffeebreak Mansion VR | io.coffeebreak.mansionvr | https://coffeebreak-quest.netlify.app/mansion-vr/ |
| pluck-it-vr | Coffeebreak Pluck It | io.coffeebreak.pluckitvr | https://coffeebreak-quest.netlify.app/pluck-it-vr/ |
| fan-club | Coffeebreak Fan Club | io.coffeebreak.fanclub | https://coffeebreak-quest.netlify.app/fan-club/ |
| fashion-3d-print | Coffeebreak Fashion 3D Print Studio | io.coffeebreak.fashion3dprint | https://coffeebreak-quest.netlify.app/fashion-3d-print/ |
| sugarloaf-vr | Coffeebreak Mount Sugarloaf VR Map | io.coffeebreak.sugarloafvr | https://coffeebreak-quest.netlify.app/sugarloaf-vr/ |
| vr-studio | Coffeebreak VR Studio | io.coffeebreak.vrstudio | https://coffeebreak-quest.netlify.app/vr-studio/ |
| pink-cafe-live | Coffeebreak Pink Cafe Live | io.coffeebreak.pinkcafelive | https://coffeebreak-quest.netlify.app/pink-cafe-live/ |
| clips-tv | Coffeebreak Clips TV | io.coffeebreak.clipstv | https://coffeebreak-quest.netlify.app/clips-tv/ |
| cblive | Coffeebreak Live | io.coffeebreak.cblive | https://coffeebreak-quest.netlify.app/cblive/ |
| vocal-social-stream | Vocal Social Stream | io.coffeebreak.vocalsocialstream | https://coffeebreak-quest.netlify.app/vocal-social-stream/ |
| coffeebreak | Coffeebreak | io.coffeebreak.coffeebreak | https://coffeebreak-quest.netlify.app/coffeebreak/ |

alice-haunted-house is a browser WebXR page on GitHub Pages. It is not part of the signed APK set.

## GitHub release assets

Upload every file in `apks/` as a release asset. There are 42 APKs, each named `<slug>.apk`.

