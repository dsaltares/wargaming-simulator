## MODIFIED Requirements

### Requirement: [measure.units] The player picks inches or centimetres
A "Units" submenu in the toolbar's "Game" menu SHALL offer Inches and Centimetres, with the
current choice marked; the default is Inches. Changing the units SHALL relabel a shown
measurement at once. Elsewhere, the "Units" menu means this submenu.

#### Scenario: [measure.units#switch] Switching units relabels
- **GIVEN** no saved units choice, the default view of a game with a 25 × 25 mm rect stand `A`
  at (0, 0) and a round stand `B` 25 mm across at (114, 0), and a ruler from `A` to `B` (89 mm)
- **WHEN** the "Game" menu is opened, its "Units" submenu is opened, and Centimetres is chosen
- **THEN** Inches is marked when the submenu opens, and the label reads `3.5"`
- **AND** after the choice the label reads `8.9 cm`, and Centimetres is marked
