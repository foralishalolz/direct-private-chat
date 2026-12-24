# BitChat expression artwork

The following transparent atlases were made with the built-in ImageGen tool, then sized and packed as local WebP sprites for BitChat. This file records the final prompts and asset locations.

## public/expressions/duets-v1.webp

A square sprite sheet of original high-end 3D iOS-style emoji for a chat app. A transparent background. Exactly 16 isolated icons aligned perfectly in a 4-column by 4-row square grid, all four rows equal in height. Each icon is centered in its own invisible square and has generous transparent padding on ALL sides. No overlap. No borders, tiles, shadows outside icons, checkers, text or labels. For the style: polished round golden-yellow emoji faces with orange edge shading, realistic soft reflections, cute lively dark eyes and rosy pink cheek blush, beautifully modelled and slightly glossy, as legible as iPhone emoji. They are pure yellow spherical emoji with no hair or bodies. Distinct icons in this exact order. TOP ROW: 1 two yellow smiley faces snuggling cheek to cheek under a red heart, 2 a yellow face blowing a bright glossy red heart kiss, 3 two yellow faces kissing each other with closed eyes, 4 an overjoyed emoji squeezing a big pink heart with little hands. SECOND ROW: 1 a sly smirking emoji biting its lip, 2 a flirty blushing emoji with lidded eyes and tongue sticking out sideways, 3 blushing emoji peeking between fingers, 4 a naughty purple smiling devil emoji with little horns and a pink tongue. THIRD ROW: 1 a laughing emoji with huge tears, 2 cross-eyed goofy emoji with tongue hanging out, 3 yellow face giving a dramatic side eye with one arched brow, 4 emoji with puckered lips and comically puffed out cheeks. BOTTOM ROW: 1 pleading shiny-eyed emoji holding a red rose, 2 an emoji smiling asleep on a fluffy white pillow with a tiny moon, 3 shy delighted smiley with hands covering mouth and two pink hearts, 4 two smiling glossy pink and red heart characters cuddling as one icon. Symmetric precise spacing, vibrant and high-contrast, usable as a production mobile asset atlas.

## public/expressions/faces-v2.webp

Create a professional 6-by-6 emoji sprite atlas with a transparent background. EXACTLY 36 different expressions, six columns, six rows, square canvas; a precise aligned grid of separated, uniform size iOS-style emoji, every face is a perfect yellow 3D sphere, crisp glossy caramel-gold rim shading, deep dark brown expressive eyes with white specular highlights, pink cheeks, beautiful craftsmanship, lavish color and shading like high-end mobile system emoji. Keep the iconic, clean, minimal familiar iOS expressions legible at tiny sizes. NOT outlines, NOT flat cartoons, no text, no padding tiles, no cast shadows, centered in every individual cell with even transparent gaps between cells on ALL sides. Each cell contains ONLY one individual face with absolutely no overlap. Six equally spaced rows ordered as follows, each left to right:
ROW 1: cheerful round-eyed grinning 😀, laughing and squinting tightly 😆, grinning with a single sweat bead 😅, tears of laughter 😂, smiling with one tear 🥲, sweet smiling with eyes closed and pink cheeks 😊.
ROW 2: smiling angel with halo 😇, slight smile 🙂, winking 😉, relieved 😌, heart eyes 😍, blushing with three floating red hearts 🥰.
ROW 3: winking blowing a kiss 😘, puckered kiss 😗, yum licking lips 😋, simple tongue out 😛, squinting tongue out 😝, goofy zany eyes tongue out 🤪.
ROW 4: raised eyebrow 🤨, smiling nerd glasses 🤓, black sunglasses smile 😎, starstruck eyes 🤩, party hat blowing party horn 🥳, knowing smirk 😏.
ROW 5: annoyed unamused 😒, disappointed 😞, single tear crying 😢, glossy puppy dog eyes pleading 🥺, open mouth sobbing with blue waterfalls 😭, flushed with big eyes 😳.
ROW 6: hot blushing red sweaty tongue out 🥵, smiling purple devil 😈, rolling eyes 🙄, surprised open mouth 😮, shushing finger on lips 🤫, angelic teary-eyed smile 🥹.
The only elements are the 36 emojis. Strong facial expressions, deeply dimensional soft polished rendering with luminous golden yellow and saturated orange edges, EXACT 6x6 grid with generous transparent gutters.

## Fun Emoji

The separate 4-by-4 eye and mouth atlases in public/expressions/fun-eyes-v1.webp and public/expressions/fun-mouth-v1.webp are adaptations of the existing vector design via the DiceBear remix. They use the component order and viewBox from @dicebear/styles 10.6.0, dist/fun-emoji.min.json. Credit and license are in public/expressions/credits.txt. Do not reorder the indices in src/lib/expressions.ts when adding future variants.

## public/expressions/moods-v1.webp

A professional square 6-by-6 sprite atlas of iOS-style high-end 3D emoji, transparent background, exactly 36 separate icons. Every cell is centered vertically AND horizontally with about 12% transparent gutters. Equal spacing. Each icon approximately 80% of cell width. No overlaps, no shadows outside icons, no labels, no text. Round luminous bright golden yellow emoji with deep amber rim shading, dimensional dark chocolate expressive eyes and white highlights, soft 3D polished mobile icon rendering. Readable distinctive expressions in the same style throughout. Exact order, left to right:
ROW 1: 😃 wide open eyes happy open mouth smile, 😄 closed happy eyes broad smile, 😁 closed happy eyes full clenched toothy grin, 🙃 upside down smile, 😚 closed eyes and blush puckered kiss, 😙 happy eyes puckered kiss.
ROW 2: 🫠 melted smiley face in yellow puddle, 🤭 happy face covering mouth with hand, 🫣 peeking shy eye between hands, 🧐 monocle face, 🤔 thinking hand on chin face, 🤗 face with two hugging hands.
ROW 3: 😔 pensive face, 😟 worried eyes frown, 😡 red angry frown, 😤 two puffs of steam from nose, 🤯 exploding top mind blown, 😱 pale screaming with both hands on cheeks.
ROW 4: 😵‍💫 spiraling dizzy eyes, 🥴 woozy face wavy mouth, 😴 closed eyes sleeping tiny blue Z symbols, 🤤 drooling smiley, 😬 awkward teeth grin, 😐 neutral straight mouth.
ROW 5: glossy red heart, glossy soft pink heart, glossy bright orange heart, glossy yellow heart, glossy green heart, glossy blue heart.
ROW 6: glossy purple heart, glossy black heart, glossy white pearl heart, glossy pale sky blue heart, two floating pink hearts, glossy red lips lipstick kiss mark.
Exactly 4 rows of yellow faces and 2 rows of bright plump hearts, on a square uniform grid. Actual transparent cutout art. Strong readable silhouettes and studio specular reflections, icon assets only.

## public/expressions/together-v1.webp and extras-v1.webp

The two new original transparent 4 by 4 sheets use 256 pixel cells and 7 pixel gutters. The first 16 duets continue to use duets-v1.webp. The next 16 and the additional reaction faces have their own sheets. Keep the joined code points stable when extending these arrays. The keyboard, group chat and reactions all use the same mapping.

## public/expressions/couple-moments-v1.webp and couple-moments-v2.webp

Two new original 4-by-4 transparent atlases generated for the app, then packed into 256 pixel cells with five pixel gutters. Scenes include kisses, holding a heart, boba dates, scarf cuddles, little plush animals, shared headphones, ramen, comfort and long-distance affection. The new coupleMoments mapping in expressions.ts indexes both sheets without changing existing message codes. These art assets are used across all emoji keyboards, messages, reactions, sticker placement and Live Draw.
