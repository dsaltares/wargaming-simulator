## ADDED Requirements

### Requirement: [theme.canvas] The 3D view ignores the theme
Everything drawn in the 3D view, including its background, the dice, rulers, move lines and
outlines, SHALL look the same in the light and dark themes. Changing the theme changes only the
page around and over the view: the toolbar, menus, dialogs, panels and text labels. It never moves
the camera.

#### Scenario: [theme.canvas#switch] Switching theme leaves the scene alone
- **GIVEN** the light theme, a new game with one rolled D6, a ruler shown, and the camera panned
  away from the initial overview
- **WHEN** the player chooses Dark
- **THEN** the view's background, lights, die colours and ruler colour are the same as before
- **AND** the camera's focus, distance, yaw and pitch are unchanged

#### Scenario: [theme.canvas#load] Loading in the dark theme
- **GIVEN** the same saved game
- **WHEN** the app is loaded once in the light theme and once in the dark theme
- **THEN** the view's background, lights and die colours are the same both times

## REMOVED Requirements

### Requirement: [theme.scene] The 3D view follows the theme
**Reason**: The view now shows a sky that suits the mat, and looks the same in both themes.
**Migration**: The background comes from the mat (`sky.mats`), and `theme.canvas` keeps the theme out
of the view.
