# Product plan

Rebuilt from the goal: *a virtual model of the entire house, with a to-do, inventory and maintenance
list on top, managed as one home, that can answer real questions.*

## Where each goal stands

| Goal | Works today | What is missing |
|---|---|---|
| **Virtual model of the house** | Answer a few questions and get a 3D model. Move, resize, add rooms and floors. Rooms change colour when work is due. | Doors, windows, finishes and paint colours, room photos, placing an appliance exactly where it stands |
| **When will my appliance fail?** | Yearly risk, likely window, cost and a 5-year savings figure for 20 kinds of appliance and system | Typing in every appliance is slow. Repairs don't affect the forecast. No recall alerts. |
| **Remodelling rooms** | A remodel is one line with a cost, time and status | **The weakest area.** No budget breakdown, steps, quotes, photos or before-and-after layout |
| **When do I replace the water filter?** | Upkeep is created with each appliance, rescheduled when done, with one reminder a day at most | It doesn't know whether you have the filter in the house |
| **Pantry and fridge detail** | Photo scan, quantities, expiry dates, low-stock marks, shopping list | Bought items don't go into inventory. No staples list, barcode, receipt or video scan. |
| **"I'm planning a BBQ"** | Checks stock and builds a list you add with one tap | Untested on the live model. No saved recipes or guest preferences. |
| **"I have $10K"** | Uses age, risk, cost, rooms and ideas | Better answers need the remodel detail above |
| **"I have 2 hours"** | Works in Ask, and free without AI on the To-do tab | Doesn't know your calendar or the weather |
| **Mobile app** | Installs from the browser: camera, offline reading, push | App store listing, account deletion |

## The main finding

The pieces exist but don't feed each other yet. The app becomes *one* home system when finishing
something in one list updates the others. That comes first because it makes every later feature
worth more, and it costs almost nothing in AI.

## Phases

### 0. Launch it for your own home
Connect real accounts, then test 20 real questions and 10 real fridge photos.
**Done when:** your family uses it for a week and the BBQ, $10K and 2-hour answers are ones you'd act on.

### 1. Connect the lists
- Tick "bought" and it goes into the right fridge or shelf.
- Upkeep knows its supplies. *Water filter due in 2 weeks, none in the house: add to list?* Finishing the job uses one up.
- Staples with a minimum amount, added to the list on their own when low.
- Tell Ask what you did: *"I changed the furnace filter today."* You confirm, and it is logged.
- Replacing an appliance retires the old one and starts the new one in one step.

**Done when:** a filter goes from due, to list, to shelf, to installed without typing it twice.

### 2. Remodel workspace
- A page per remodel: budget lines, planned against actual, steps, contractor quotes, photos.
- Try a layout. Copy a floor, move walls, compare before and after in 3D, keep or discard.
- Materials from room size: paint, flooring and trim quantities.
- Budget planner: enter $10K, see ranked options side by side with the reason for each.
- Room record: paint colours, flooring, finishes, manuals.

**Done when:** you can plan one real room from idea to finished budget in the app.

### 3. Faster to fill in
- Photograph an appliance's rating plate to get brand, model, serial and age.
- Walk through a room with photos and get its appliances suggested.
- Grocery receipts, barcodes, and fridge video.
- Recall alerts matched to brand and model.

**Done when:** a new home is set up in under 15 minutes.

### 4. App stores and other families
- App Store and Google Play versions, account deletion, data export.
- Calendar and weather, so "next weekend" is real.
- Seasonal upkeep by climate.
- Home report for insurance or a sale.
- Pricing, if you want to sell it. AI use is already metered per home.

## Decisions for you

1. **Is Phase 2 more urgent than Phase 1?** If you have a remodel coming up, swap them. They don't depend on each other.
2. **Family app or product to sell?** Selling moves account deletion, privacy policy and error tracking ahead of Phase 2.
