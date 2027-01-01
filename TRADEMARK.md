# Names and marks

The code in this repository is free: ours under the licences in [LICENSING.md](LICENSING.md), the projects it is built on under their own ([NOTICE](NOTICE)). You may use, change and sell it. The licences cover the code, not names and logos, so that people always know who made what they are using. This page covers two names, from two different projects.

## Pominis

"Pominis", "Pominis Studio" and the logo (a red and a white half, one over the other, forming a play arrow) are ours.

**You may, without asking:**

- say what is true: "made with Pominis Studio", "plays Pominis stories", "a plugin for Pominis Studio", "a fork of Pominis Studio";
- write, teach, make videos and talk about it, with screenshots;
- build it from this source unchanged, use it, and pass it on under its name;
- keep the name while you work on a change you intend to contribute;
- remove our name from a story you have made: the story is yours.

**Please do not, without our written permission:**

- use the name "Pominis", or one easily confused with it, for a modified version, a product, a service or a company;
- use our logo, or one that looks like it, for your own product;
- say or suggest that we made, reviewed or endorse your work.

**If you publish your own version**, it needs its own name. One command changes it: `node pominis/dev/rename.mjs "Your Studio"` replaces our name wherever the Studio speaks of itself, and our logo with a plain one. Licences, copyright lines, [NOTICE](NOTICE) and the [list of authors](pominis/NOTICE.md) stay, as the licences require.

**The same command removes our addresses.** This source uses pominis.com for signing in, publishing and the community ([`pominis/brand.mjs`](pominis/brand.mjs)); a renamed version connects to nothing until you enter addresses of your own there. `POMINIS_SERVICE=none POMINIS_COMMUNITY=none POMINIS_SITE=none` does the same for a single build and start. The free library of sounds and music is contacted when someone opens or searches it; `library: ''` in the same file turns that off.

**The format is free for everyone.** Any program may read, write and play these stories, and may say so by the format's name: "plays the Pominis Story format", "exports Pominis Story format". You do not need our permission to write a player or an editor.

Not sure? Write to colin@pominis.com. Most uses are fine.

## OpenFilm

This Studio is a changed version of [OpenFilm](https://github.com/openfilm/openfilm) under its own name. "OpenFilm" and its logo belong to that project, and what one may do with them is said by it. Its rules, as they stood when we took it over on 23 December 2026 ([today's](https://github.com/openfilm/openfilm/blob/main/TRADEMARK.md) count):

> ### You can
>
> - Say what your work does with OpenFilm: "made with OpenFilm", "an OpenFilm film", "works with OpenFilm", "for the
>   OpenFilm format".
> - Refer to OpenFilm in articles, talks, tutorials, courses and videos.
> - Fork this repository and keep the name while you work on changes you mean to send back.
> - Redistribute unmodified releases under their own name.
>
> ### You can't, without written permission
>
> - Name a modified version, a product, a hosted service or a company "OpenFilm", or anything easily confused with it.
>   A fork you publish as your own needs its own name.
> - Use the OpenFilm logo for your own product or service, or a logo that looks like it.
> - Suggest that the OpenFilm project made, endorses or supports your work when it does not.
> - Use "openfilm" in a domain name, package name or account name in a way that looks official.
>
> ### Questions
>
> Write to support@openfilm.dev. If you are not sure whether a use is fine, ask: most are.
