# Changelog

What shipped, and when, newest first. [FEATURES.md](docs/FEATURES.md) describes
each feature as it stands today; this file records when it arrived or
changed. Planned work is in [ROADMAP.md](docs/ROADMAP.md), ideas in
[IDEAS.md](docs/IDEAS.md).

The app has no releases yet, so entries are grouped by date. When something
ships, add it under today's date and update docs/FEATURES.md in the same change.

## 2026-12-27

### Added

- Two-step verification: on Profile → Security, members can turn on sign-in
  codes by email, by an authenticator app (with backup codes), or both.
  Email/password sign-in then asks for a code, with an option to trust the
  device for 30 days. Admins always get codes by email; they can't turn it
  off.

- Friend is a built-in role on the person page's "Friends, witnesses &
  godparents" card, so a friend — and, through them, the friend's own
  family — can be linked to someone in the tree. GEDCOM 7 exports it as
  `ROLE FRIEND`; import also recognises "ven" and "veninde".
- Friends on the tree: a badge on the card of anyone with friends recorded,
  and a Friends list in the tree's side panel with a button that opens each
  friend's own family tree.

### Changed

- Creating a new person, from the People list or with "Create new person" in
  the tree, opens their page with Personal details ready to edit.
- The login page shows only the sign-in card, without the navigation bar, and
  has light/dark and language switches. The invitation page has the language
  switch too. The language is remembered on the device until you sign in;
  then the account's own language applies at once.

### Fixed

- Restoring a backup works again: it had failed every time since map places
  were added. Backup files made before this fix can't be restored, so make a
  new one.
- Restoring a backup is all or nothing: a damaged file, a file that isn't a
  backup, or an error halfway leaves the database as it was. Before, it could
  lose every relationship in the tree or stop the server.
- A backup and a restore can no longer run at the same time, and an admin
  whose restore was refused for that reason gets a notification.
- Albums and people with more than 250 photos show all of them, and album
  downloads include all of them.
- A photo download that breaks off halfway no longer stops the server.
- Profile photos must be JPEG, PNG, WebP or GIF. Other files, such as SVG or
  HTML renamed to look like an image, are refused or saved as a plain image.
- Photo and album ids are checked before they're sent on to Immich, so a
  crafted link can't reach other parts of its API.
- Two people with a marriage or other union between them can't be merged,
  even if the tree itself doesn't link them as spouses.
- Correcting the groom or bride on a marriage record, or deleting the record,
  also removes the spouse link it made, so the wrong person no longer stays
  on as a spouse.
- A parent link that would make someone their own ancestor is refused, with a
  message saying so.
- "My ancestors", the ancestor badge and Overview agree: all go back 25
  generations, and none count step- and foster-parents.
- The tree opens much faster in large families.
- After merging two people, saving a census, church or marriage record no
  longer brings back an event or marriage the merge had combined.
- Emails are sent again if the mail server is briefly away, and sign-in codes
  and invitation links are no longer kept once sent.
- Adding a dropdown option that already exists says so, instead of showing a
  database error.
- If saving a new profile photo fails, or removing one does, the old photo is
  kept.
- Uploading a backup or photo no longer loads the whole file into the
  frontend server's memory.
- English is British English throughout: dates and times are written the
  British way everywhere (the Members page's invitation dates said
  "Dec 27, 2026", and Overview's "checked at" times used a 12-hour clock),
  and the spelling is British ("Customise", "Centre tree here", "Colours").
- More of the app follows the selected language: sign-in, sign-up,
  invitation and password errors (wrong password, account already exists,
  too many attempts, not invited, …); the photo viewer's and photo book's
  buttons and page counter; the upload area's "Drag photos here, or
  browse"; the tag field; the "Choose a photo" crop dialog; the "System
  default" font in the theme editor; and a few more error messages.

- Date fields follow the selected language: the Exact/About/Before/After/
  Between dropdown in front of a date, "and" between a range's two dates,
  and the date-picker buttons now show in Danish too. The date picker's
  month and weekday names, and its first day of the week, follow the app's
  language instead of the browser's, as do the "checked at" times on
  Overview.
- Dropdown choices follow the selected language: roles (friend, godparent,
  witness, …), life event types, union statuses, census positions and the
  other Settings-managed choices now show in Danish for Danish users. Each
  choice has an English and a Danish label, both edited in Settings → Dropdown
  options; one without a Danish label shows its English one. The static site
  uses the labels for its own language, and GEDCOM import also matches the
  Danish labels.
- Buttons, tabs and other clickable controls show the pointing-hand cursor
  on hover again (disabled ones keep the arrow), and every delete (bin)
  icon is red.

## 2026-12-08

### Added

- Glass surfaces: a theme can now be solid or frosted glass, with subtle,
  medium or strong frost (Settings → Appearance → theme editor). Cards, the
  header, menus and dialogs become translucent and blurred over a soft glow
  made from the theme's own colors.
- Aurora, a new built-in glass theme (teal and violet, Figtree), now the
  family site's default.
- Motion: pages fade in as you move between them, cards on the Overview
  and the People card view rise in one after another, clickable person
  cards lift on hover, and keyboard focus gets a soft glow. All of it is off
  when the system asks for reduced motion.
- Loading states show shimmering placeholder lines instead of "Loading…".
- A new header: a floating glass bar with Overview, People, Tree, Photos and
  Notes, an Administration menu (Members, Tools, Settings) for admins, and a
  slide-in menu on phones and tablets.
- The person page opens with a hero: a large portrait over a blurred wash of
  the same photo, the life years, and the parents and spouses as chips that
  link to them.
- The Overview opens with a greeting, the tree in one sentence, quick links
  to People and the tree, and the headline figures as glass tiles.
- ⌘K / Ctrl+K (or "/") opens a command palette: find a person by name, jump
  to any page, switch dark mode or language, sign out, or search notes,
  citations and records.

### Changed

- The header search box is now the command palette; full-text search is
  one of its actions and in the user menu. My Notes moved from the user
  menu into the main navigation, Members into the Administration menu.
- The default theme is Aurora instead of Nova. A system setting for reduced
  transparency or more contrast always gets solid surfaces.

## 2026-10-31

### Added

- More consistency warnings: two children of one mother born closer than
  Settings → Person's "fewest months between births" (8 by default, twins
  aside); a daughter's patronymic ("-datter") on a man, or a son's ("-sen")
  on a woman born before 1800; a sibling with the same given name while both
  were alive by what's recorded (a missing death, or one person entered
  twice); and a marriage after the partner's death.

## 2026-10-11

### Added

- Overview cards for the family: "On this day", "Featured ancestor", "The
  family at a glance" and "Where the family came from".
- Overview cards for editors: "Research to-do", "Census gaps" and "Recently
  added and changed". For admins: "Things to look at" and "System status".
- Settings → Overview chooses which cards show and in what order. Each member
  can hide cards for themselves (Customize) and drag them into their own order
  (Arrange).
- Settings → Person page: which cards show and in what order, how names read
  ("Anders Jensen", "JENSEN, Anders", "Anders JENSEN"), full dates or years,
  whether ages show, and the Family card's scope (half-siblings, step-relatives,
  in-laws).
- What Viewers see of living people is now a setting: name only, name and
  birth year, or nothing.
- Consistency warnings: facts that can't all be true (death before birth, a
  parent too young, a child born after the mother died, …), shown at the top
  of the person page and listed in Tools → Data integrity. The limits are set
  in Settings → Person.

### Fixed

- Privacy: the People list's date, place and "Missing" filters, and sorting or
  grouping by birth, death, age or place, no longer reveal hidden facts about
  living people to Viewers.

## 2026-10-10

### Added

- Records entered as written: census households and church book entries
  (baptism, marriage, burial), with every person named, linked to the tree or
  used to create them. Saving creates the events, marriages, associations and
  citations the record implies.
- Built-in censuses for Denmark, Norway, Sweden, England & Wales, Scotland, the
  USA and Canada, plus custom censuses in Settings.
- Records suggest the parent and spouse links they imply, or make them
  automatically (a Settings choice).
- A Records card on the person page with census coverage (found, searched but
  not found, not yet searched), and birth estimates from recorded ages.
- Records settings.
- Personal details opens as "life at a glance", with a generated life summary
  and milestones.
- Duplicate person detection (Tools → Possible duplicates), with Danish names
  compared by sound. "Merge with…" lists likely duplicates first.
- Themes: five built in (Nova, Heritage, Fjord, Meadow, Ink); admins choose
  the family site's theme and make their own, and members can pick a different
  one on their profile.
- Static family website: Tools → Family website exports the whole tree as a
  zip of plain pages, with the interactive tree chart.
- Research checklist behind the person page's "research completeness" bar,
  and a "Missing" filter on the People list.
- Full-text search (`/search`, and a search box in the header) across notes,
  citations, events, places, marriages, roles, research notes and records.
- Tree cards say how each person is related to the centre person, and the line
  between partners shows the marriage year.
- People list: search, filters, sort and page are kept in the URL; header
  sorting; "Similar spellings"; one- or two-line rows; grouping by last name,
  birth century or birth parish; a Columns menu; "My ancestors" and "Open
  research notes" filters; Settings → People list.
- Overview: "Your place in the tree" and "Continue where you left off".
- Data integrity check for record ages that disagree with a recorded birth.
- Development tools on localhost: the component showcase.

### Changed

- The shared component library moved to shadcn/ui on Base UI. React Aria stays
  for the photo grid, file drop zone, tag chips and calendar.
- The tree chart moved into its own package (`packages/tree-chart`), shared
  with the static family website.

## 2026-10-09

### Added

- Tree display settings on the Settings page: photos, gender badge, mourning
  band, relationship labels, marriage years, date detail, direct-line
  highlighting, and the chart and direction the tree opens with.
- Getting around a big tree: re-centring glides instead of reloading, "Find in
  tree", a minimap, and full keyboard control.
- Doing things from the tree: a right-click menu on cards, a "+" menu to add
  relatives, export as PNG, PDF or SVG, and the tree reopening where each
  member left it.
- Personal details opens as a readable profile with an Edit button.
- Family events (children's births and deaths, a spouse's or parent's death)
  in the Life events timeline.
- Presumed deceased: a hint on the person page, a Tools check to mark everyone
  it applies to, and the same rule in GEDCOM import.

## 2026-10-08

### Added

- Merge a duplicate into a person ("Merge with…"), with a preview of what
  moves.
- Show both sides, ancestors only, or descendants only on the tree.
- Remove a parent, spouse or child relationship from the tree's side panel.
- GEDCOM 7.0 export alongside 5.5.1.
- Members and roles (Admin, Editor, Viewer) and a Members page.
- Joining by invitation only: email invitations valid for 14 days, with a role,
  an optional "this is you" person and a personal message.
- Living people are shown to Viewers by name only.

### Changed

- The tree view is now drawn with topola (it was React Flow), with relatives,
  ancestors and descendants charts, two directions, and pan/zoom.
- Immich is optional: when it isn't configured or can't be reached, the photo
  features are turned off and the Overview says why.

## 2026-10-06

### Added

- GEDCOM import from the Tools page, with a preview before importing.
- Witnesses, godparents and other roles on a person's records.
- GEDCOM round-trip for privacy restrictions (RESN), research to-dos, place
  coordinates, repositories and external IDs (FamilySearch, Ancestry, REFN,
  EXID), with an "External IDs" card on the person page.
- Add a sibling directly from the tree.
- Physical and virtual albums, album categories, photo book reading mode,
  manual photo order, and captions and Immich tags per photo.
- Delete albums and photos, and remove a photo from an album.

### Changed

- GEDCOM export carries this app's own fields as underscore tags, so export
  followed by import is lossless.
- The language switcher moved to the header.

## 2026-09-29

### Added

- English/Danish language switching, saved to the account. It covers every
  page, backend error messages and Danish free-text dates ("ca. 1854").
- GEDCOM 5.5.1 export from the Tools page.
- Data integrity checks and a two-store consistency check (Postgres vs. the
  Apache AGE graph).
- "Download all albums" as a queued zip, with a notification when it's ready.
- Set a person's profile photo from an Immich photo, with a circular crop.
- Album date and place, with a filters panel and sort.

## 2026-09-27

### Added

- Notifications: a bell in the header for finished background jobs, with mark
  as read and delete.
- Personal notes: a Notes page with each member's own markdown notes.
- Database backup and restore on the Tools page, run as background jobs.

## 2026-09-26

### Added

- Family card on the person page.
- Research notes per person.

## 2026-09-25

### Added

- People list (renamed from "Person list") with real pagination.
- Profile page: display name, phone number, password, light/dark/system mode,
  and the person who is you.

## 2026-09-23

### Added

- Markdown notes: a rich editor for every notes field.
- Tree view (`/tree`): ancestors and descendants around one person, expandable
  generation by generation, with a docked detail panel and adding relatives
  from the tree.
- Family photo library via Immich: albums, upload, adding existing photos,
  face detection linked to people, and a person's Photos card.

### Changed

- Birth and death are recorded as life events, so they're cited like any other
  event.

## 2026-09-22

### Added

- A list of everyone in the tree, with avatars, gender, living/deceased badge
  and age.
- Settings, including editable dropdown options (Settings → Dropdown options).

### Changed

- The frontend moved to TanStack Start (SSR), with its server side as a proxy
  to the backend.

### Fixed

- Editing an alternate name.
- Orphaned relationship links.

## 2026-09-21

### Added

- Person records: names, nicknames, title and suffix, gender, birth and death
  with approximate or range dates, living/deceased flag, notes, and a computed
  age.
- Alternate names, with notes, editable after adding.
- Life events (christening, burial, emigration, occupation, …) with
  structured per-type detail fields, sorted chronologically.
- Relationships: parents, spouses and children, with parentage type.
- Marriages/unions with status, start/end dates and places, and more than one
  per pair.
- Sources and citations on a person or on a specific fact, with a confidence
  level.
- A human-readable public id per person (e.g. `LZ4Y-9K2`).
- Unified, forgiving date entry with a live preview.
- Autocomplete on title and suffix.
- Person profile photo, uploaded to the backend.
- Printable single-person report (family group sheet).
- Delete a person who has no recorded relatives, and confirm before removing
  names, events or relationships.
- Sign-in by email/password or Google.
- Dark mode.

## 2026-09-20

- First commit: the monorepo (NestJS backend, React frontend, Postgres with
  Apache AGE).
