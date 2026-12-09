# Pollution Detective

An environmental mystery investigation game built with HTML5 Canvas, CSS3, and vanilla JavaScript. Step into the boots of Greenhaven's lead **Pollution Detective**, scan for hidden pollutants, follow air/water/land trails, avoid environmental hazards, and identify the culprits behind the crisis across six levels.

## Launching the Game

You can launch the game directly by opening `index.html` in any modern web browser, or serve the folder locally:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / `Arrow Keys` | Move the Pollution Detective within the arena |
| `SPACE` | Activate Pollution Scanner pulse (reveals nearby hidden clues) |
| `E` | Investigate nearby suspicious location & identify source |
| `P` | Pause / Resume investigation |
| `Esc` | Close investigation modal / Return to Main Menu |

## Gameplay Mechanics

- **Pollution Scanner (`SPACE`)**: Emits an expanding sonar radius that reveals hidden clues and buried waste sites. Uses energy that recharges automatically over time.
- **Pollution Trails**: Follow **water**, **air**, and **land** trails connecting affected areas to their sources. Air plumes dynamically shift with changing wind direction in city/industrial zones.
- **Investigation & Misleading Clues (`E`)**: Inspect hotspots to read clue analyses. Rule out false leads and select the true pollution source to solve each case.
- **Hazards & Safety**: Avoid contaminated zones, moving environmental hazards, and traffic. Losing all safety or running out of time triggers Game Over.
- **Scoring & Star Rating**: Earn points for discovering clues (`+100`), ruling out false leads (`+75`), identifying true sources (`+250`), plus **Safe Investigation** and **Time** bonuses. Earn 1–3 stars per level; progress and best scores are saved in `localStorage`.
- **Audio Controls**: Toggle mute or adjust volume at any time using the bottom-right audio bar.

## Levels

1. **Level 01 – The First Clue** (*Easy*, 1:30): Guided tutorial introducing movement, scanning, and source identification at Willow Creek.
2. **Level 02 – Confusing Signals** (*Easy*, 2:00): Sift through competing air, water, and land signals and rule out misleading clues at Harbor Docks.
3. **Level 03 – The Hidden Dumping Ground** (*Medium*, 2:15): Scan the forest floor to uncover concealed chemical waste sites and contaminated soil.
4. **Level 04 – The Toxic City** (*Medium*, 2:30): Track shifting wind plumes, factory smokestacks, and moving vehicles across the city.
5. **Level 05 – The Contaminated River** (*Hard*, 2:45): Follow flowing river currents and contaminated mixing zones upstream to 3 discharge points.
6. **Level 06 – The Ultimate Pollution Mystery** (*Expert*, 3:00): Combine every skill across forest, river, and Apex Chemical Plant zones to save Greenhaven.
