# Spec Delta

## ADDED Requirements

### Requirement: [online.draw] The server draws the dice
At a shared table the server SHALL draw every roll and reroll (`dice.draw`), of the Dice panel, the "Terrain card" dialog
and the "Set up battle" wizard alike. The browser sends only the kinds of dice and the target, or which dice to reroll.
The server refuses a `dice.roll` or `dice.reroll` command from a browser. A request that it receives again
(`online.once`) isn't drawn again.

#### Scenario: [online.draw#roll] A roll
- **GIVEN** `Ana` and `Bo` at the same new Generic game, and a server whose random source always returns 2
- **WHEN** `Ana` asks for three D6s and a Scatter die with target 5
- **THEN** step 1 is a `dice.roll` of three D6s showing 3 and a Scatter die showing face 3 with heading 2, in that order,
  with target 5 and seed 2, and both receive it

#### Scenario: [online.draw#reroll] A reroll
- **GIVEN** a shared game whose latest roll is D6s showing 1, 4, 2 and 6, with target 4, and a server whose random source
  then returns 0, 11 and 5
- **WHEN** `Ana` asks to reroll the failed dice
- **THEN** the next step is a `dice.reroll` of `failed` with faces 1 and 6 and seed 5

#### Scenario: [online.draw#chosen-faces] Faces chosen by a browser
- **GIVEN** a shared game whose latest roll is one D6 showing 1, with target 4
- **WHEN** the server is sent a `dice.roll` command of one D6 showing 6, and then a `dice.reroll` command of `failed` with
  face 6
- **THEN** it refuses both, the game has no new steps, and other players receive nothing

#### Scenario: [online.draw#limits] Requests that aren't valid
- **WHEN** the server is asked for a roll of no dice, of 51 D6s, and of one D6 with target 7
- **THEN** it refuses all three, and the game has no steps

#### Scenario: [online.draw#resent] The answer got lost
- **GIVEN** `Ana`'s roll of three D6s became step 1 and the connection dropped before any answer arrived, and the server's
  random source would give other faces next
- **WHEN** the table reconnects and asks again
- **THEN** the game has one roll, with the faces of step 1, on every table

#### Scenario: [online.draw#older] A game from before this change
- **GIVEN** a stored game whose steps 1 and 2 are a `dice.roll` and a `dice.reroll` that a browser drew
- **WHEN** the server is updated and `Ana` opens the table
- **THEN** it shows both rolls with the same faces, and "Undo" is enabled

### Requirement: [online.roll-wait] Waiting for the dice
From asking for a roll until it arrives or is refused, a table SHALL keep showing the rolls it has, with every button
that rolls, "Undo", "Redo" and the keys of those two off. After 1 second it reads "Rolling…" in the Dice panel and in the
dialog that asked. Other changes work meanwhile. A roll whose request was lost with the connection is asked for again
after reconnecting.

#### Scenario: [online.roll-wait#slow] A slow server
- **GIVEN** `Ana` at a table whose latest roll is D6s showing 2 and 5, with target 4, the Dice panel open, and a server
  that takes 2 seconds to answer
- **WHEN** they click "Roll"
- **THEN** at once "Roll", "Reroll failed", "Reroll successes", "Roll again", "Undo" and "Redo" are disabled, and the
  tray and the log still show that latest roll
- **AND** the panel reads "Rolling…" after 1 second and not before
- **AND** when the roll arrives its dice tumble, "Rolling…" is gone, and "Roll", "Roll again" and "Undo" are enabled

#### Scenario: [online.roll-wait#quick] A quick server
- **GIVEN** a server that answers within 200 ms
- **WHEN** `Ana` clicks "Roll"
- **THEN** the dice tumble, and "Rolling…" was never shown

#### Scenario: [online.roll-wait#keys] Ctrl+Z
- **GIVEN** `Ana` moved a stand to (100, 0) and then asked for a roll that hasn't arrived
- **WHEN** they press Ctrl+Z
- **THEN** the stand stays at (100, 0), and nothing is undone when the roll arrives

#### Scenario: [online.roll-wait#move] A move meanwhile
- **GIVEN** a stand at (0, 0), and `Ana`'s first roll not yet answered
- **WHEN** they drag the stand to (300, 0)
- **THEN** it is there by the next rendered frame, the roll becomes step 1 and the move step 2, and both stay

#### Scenario: [online.roll-wait#other-roll] Someone else's roll arrives first
- **GIVEN** `Ana`'s roll of two D6s not yet answered
- **WHEN** `Bo`'s roll of three D6s arrives, and then `Ana`'s
- **THEN** after the first `Ana`'s table shows `Bo`'s three dice and "Roll" is still disabled
- **AND** after the second it shows `Ana`'s two dice and "Roll" is enabled

#### Scenario: [online.roll-wait#dropped] The request got lost
- **GIVEN** `Ana` asked for a roll, and the connection dropped before the server received it
- **WHEN** the connection comes back
- **THEN** the roll becomes one step, both tables show the same faces, and "Roll" is enabled on `Ana`'s

### Requirement: [online.reroll] A reroll is of the roll one saw
The server SHALL refuse a reroll when the game's rolls aren't the ones its player was shown when asking, because a roll,
or the undo or redo of one, came first. Nothing is rerolled, and only that player sees "Someone else rolled first. Nothing
was rerolled." Changes that aren't rolls don't matter.

#### Scenario: [online.reroll#both] Both reroll
- **GIVEN** `Ana` and `Bo` at a table whose latest roll is D6s showing 1, 1 and 6, with target 4
- **WHEN** both click "Reroll failed" before hearing of the other's, and `Ana`'s request arrives first
- **THEN** the game has one new roll, a reroll of two dice, on both tables
- **AND** `Bo` sees the message once, `Ana` sees none, and `Bo`'s "Roll" is enabled

#### Scenario: [online.reroll#undone] The roll is undone first
- **GIVEN** a table with two rolls, each with a failed die
- **WHEN** `Bo` undoes the second, and `Ana` clicks "Reroll failed" before hearing of that
- **THEN** the game has one roll, and `Ana` sees the message

#### Scenario: [online.reroll#move] A move comes first
- **GIVEN** a table whose latest roll has one failed die
- **WHEN** `Bo` moves a stand, and `Ana` clicks "Reroll failed" before hearing of that
- **THEN** the move and the reroll both stay, and `Ana` sees no message

### Requirement: [online.dialog-rolls] Dialogs that wait for their dice
While the "Set up battle" wizard waits for its roll, everything in it but "Cancel" and Escape SHALL be off. It goes on
with the faces of the roll it asked for, whatever else was rolled. Cancelled meanwhile, its roll still joins the log, and
nothing else happens. A card drawn in the "Terrain card" dialog becomes the current card when its dice arrive, even if the
dialog was closed.

#### Scenario: [online.dialog-rolls#wait] The wizard waits
- **GIVEN** `Ana` in the wizard at "Topography" with every field answered, and a server that takes 2 seconds to answer
- **WHEN** they click "Roll"
- **THEN** every field and button of the wizard except "Cancel" is disabled, and it reads "Rolling…" after 1 second
- **AND** when the roll arrives the step shows its two dice and both scores

#### Scenario: [online.dialog-rolls#own] Someone else rolls in between
- **GIVEN** `Ana`'s wizard at "Terrain score", waiting for its roll
- **WHEN** `Bo`'s roll of two D6s showing 6 and 6 arrives, and then the wizard's, showing 1 and 2
- **THEN** the wizard's score is 3

#### Scenario: [online.dialog-rolls#cancelled] Cancelled while waiting
- **GIVEN** `Ana`'s wizard at "Card", waiting for its draw, and no current card
- **WHEN** they click "Cancel", and the roll then arrives
- **THEN** the log has the roll, the "Terrain card" dialog reads "No card drawn yet.", and no terrain was added

#### Scenario: [online.dialog-rolls#card] The card dialog closed
- **GIVEN** `Ana` clicked "Draw a card" in the "Terrain card" dialog and closed it before the dice arrived
- **WHEN** they arrive, showing 1 and 1, and the dialog is opened again
- **THEN** it shows card 1

## MODIFIED Requirements

### Requirement: [online.own] One's own changes show at once
A change other than a roll (`online.roll-wait`) SHALL show on its player's table at once, before the server answers. When
another player's step is numbered first, the table shows that step and then the player's unanswered changes on top. A
change that the server refuses is taken back, with the message "Someone else changed the table first. Your last change was
taken back."

#### Scenario: [online.own#at-once] Before the answer
- **GIVEN** a server that takes 2 seconds to answer
- **WHEN** `Ana` moves a stand to (300, 0)
- **THEN** it is at (300, 0) on `Ana`'s table by the next rendered frame, and "Undo" is enabled

#### Scenario: [online.own#both-stay] Both fit
- **GIVEN** stands `A` and `B`, and `Ana`'s move of `A` not yet answered
- **WHEN** `Bo`'s move of `B` arrives as step 1, and then `Ana`'s as step 2
- **THEN** `Ana`'s table shows both moves from step 1 on, and no message

#### Scenario: [online.own#taken-back] Only one fits
- **GIVEN** `Ana` and `Bo` at a table with unit `U`
- **WHEN** `Bo` deletes `U`, and `Ana` moves it before hearing of that
- **THEN** `U` is gone from both tables, `Ana` sees the message once, and `Bo` sees none
