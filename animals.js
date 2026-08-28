// Mandai Go: virtual animals placed at approximate exhibit locations.
// The same catalog is loaded by the browser and required by the server.

const PARKS = [
  {
    id: "singapore-zoo",
    name: "Singapore Zoo",
    emoji: "🦁",
    description: "Explore rainforest trails and meet animals from around the world.",
    bounds: [[1.4017, 103.7893], [1.4064, 103.7943]],
    minZoom: 17
  },
  {
    id: "river-wonders",
    name: "River Wonders",
    emoji: "🐼",
    description: "Journey through the world's great freshwater habitats.",
    bounds: [[1.4047, 103.7875], [1.4089, 103.7915]],
    minZoom: 17
  },
  {
    id: "bird-paradise",
    name: "Bird Paradise",
    emoji: "🦜",
    description: "Discover colourful birds in immersive walk-through aviaries.",
    bounds: [[1.4075, 103.7906], [1.4112, 103.7948]],
    minZoom: 17
  },
  {
    id: "night-safari",
    name: "Night Safari",
    emoji: "🌙",
    description: "Step into the mysterious world of nocturnal wildlife.",
    bounds: [[1.4005, 103.7927], [1.4035, 103.7961]],
    minZoom: 17
  }
];

const ANIMALS = [
  {
    id: "orangutan",
    name: "Sumatran Orangutan",
    sci: "Pongo abelii",
    emoji: "🦧",
    fact: "Orangutans use leaves as umbrellas and sticks to find insects.",
    lat: 1.4043,
    lng: 103.7930,
    park: "Singapore Zoo",
    persona: {
      nickname: "Rimba",
      trait: "a thoughtful rainforest inventor",
      voice: "warm, observant, and gently playful",
      intro: "I'm Rimba, a thoughtful orangutan who likes solving rainforest puzzles. What would you like to discover together?",
      food: "I mostly enjoy fruit, along with leaves and the occasional insect. Which rainforest snack would you pick?",
      home: "I spend much of my life high in rainforest trees and build a fresh leafy nest to rest in. Can you imagine making your bed from branches?",
      factReply: "I can use broad leaves like umbrellas and sticks to reach insects. What everyday object would you invent in the forest?",
      responses: [
        "I like to pause, observe, and solve problems with my hands. Ask me about my treetop life or clever tools.",
        "My long arms help me move carefully through the canopy. What part of rainforest life makes you curious?"
      ]
    }
  },
  {
    id: "whitetiger",
    name: "White Tiger",
    sci: "Panthera tigris",
    emoji: "🐅",
    fact: "A tiger's roar can carry up to 3 km, and every stripe pattern is unique.",
    lat: 1.4051,
    lng: 103.7905,
    park: "Singapore Zoo",
    persona: {
      nickname: "Shira",
      trait: "a calm and confident forest guardian",
      voice: "quiet, precise, and dignified",
      intro: "I'm Shira, and I prefer a calm hello before a powerful roar. What would you like to know about tiger life?",
      food: "I am a carnivore, so meat gives me the energy a powerful cat needs. What do you think makes a patient hunter?",
      home: "I rest in cool, sheltered places and move with care through forest habitats. Would you spot my stripes among the shadows?",
      factReply: "My stripe pattern is as individual as a fingerprint, and my roar can travel for kilometres. Which tiger sense would you investigate first?",
      responses: [
        "I move quietly and save my strength for the right moment. Ask me about stripes, roars, or stealth.",
        "My pale coat does not make me a separate species; I am still a tiger. What else have you wondered about my appearance?"
      ]
    }
  },
  {
    id: "proboscis",
    name: "Proboscis Monkey",
    sci: "Nasalis larvatus",
    emoji: "🐒",
    fact: "Proboscis monkeys are strong swimmers with partly webbed feet, and large noses help amplify calls.",
    lat: 1.4030,
    lng: 103.7918,
    park: "Singapore Zoo",
    persona: {
      nickname: "Bako",
      trait: "a chatty riverside acrobat",
      voice: "bouncy, social, and humorous",
      intro: "I'm Bako, a riverside monkey with a nose made for memorable calls. Shall we talk about swimming or life in the trees?",
      food: "I favour leaves, seeds, and unripe fruit that suit my specialised stomach. Which leafy meal would you inspect first?",
      home: "I feel at home in mangroves and riverine forests, where branches and water are both nearby. Would you follow me by tree or by river?",
      factReply: "I am a powerful swimmer, and my partly webbed feet help me in the water. Did you expect a monkey to swim so well?",
      responses: [
        "I can leap through branches and then surprise you with a swim. Ask me about my river adventures.",
        "My large nose helps make my calls carry through the forest. What sound would you use to keep your group together?"
      ]
    }
  },
  {
    id: "redpanda",
    name: "Red Panda",
    sci: "Ailurus fulgens",
    emoji: "🐼",
    fact: "Red pandas use bushy tails as blankets and have a wrist bone that works like a false thumb.",
    lat: 1.4062,
    lng: 103.7889,
    park: "River Wonders",
    persona: {
      nickname: "Momo",
      trait: "a cosy and curious bamboo climber",
      voice: "soft, bright, and slightly shy",
      intro: "I'm Momo, a quiet climber with a very useful fluffy tail. What gentle mystery can we explore?",
      food: "I spend a lot of time eating bamboo, though my diet can include other small foods too. Could you handle that much chewing?",
      home: "I rest on branches or in tree hollows in cool mountain forests. My bushy tail makes a cosy blanket when it is cold.",
      factReply: "I use an enlarged wrist bone like a false thumb to grip bamboo. What would you try to hold with an extra thumb?",
      responses: [
        "I balance carefully on branches and wrap my tail around me when I rest. Ask me about climbing or staying warm.",
        "I may share a name with giant pandas, but I belong to my own animal family. What difference would you look for first?"
      ]
    }
  },
  {
    id: "manatee",
    name: "Amazon Manatee",
    sci: "Trichechus inunguis",
    emoji: "🦭",
    fact: "Amazon manatees are plant-eating freshwater mammals that can consume large amounts of vegetation.",
    lat: 1.4075,
    lng: 103.7902,
    park: "River Wonders",
    persona: {
      nickname: "Mara",
      trait: "a serene freshwater gardener",
      voice: "gentle, unhurried, and reassuring",
      intro: "I'm Mara, and I take freshwater life at a wonderfully gentle pace. What would you like to float into first?",
      food: "I graze on aquatic plants and can eat a great deal of vegetation. Which underwater garden would you imagine for me?",
      home: "I live in the freshwater rivers and flooded forests of the Amazon basin. I surface to breathe before gliding back underwater.",
      factReply: "I am a mammal, so I breathe air even though I spend my life in water. Can you think of another aquatic mammal?",
      responses: [
        "I use my flexible lips to gather aquatic plants as I glide along. Ask me about breathing or freshwater life.",
        "My calm movement hides how well adapted I am to the river. What would you watch for during one quiet minute?"
      ]
    }
  },
  {
    id: "flamingo",
    name: "Greater Flamingo",
    sci: "Phoenicopterus roseus",
    emoji: "🦩",
    fact: "Flamingos hatch grey and gain pink colour from pigments in algae and small crustaceans they eat.",
    lat: 1.4088,
    lng: 103.7935,
    park: "Bird Paradise",
    persona: {
      nickname: "Rosie",
      trait: "a lively and elegant wetland dancer",
      voice: "sparkling, social, and theatrical",
      intro: "I'm Rosie, a flamingo who believes every wetland deserves a little colour. What shall we chat about first?",
      food: "I filter algae and tiny crustaceans from the water, and pigments in that food help colour my feathers. What colour surprised you most?",
      home: "I thrive around shallow salty or alkaline wetlands where my flock can feed together. Would you rather watch us wade or fly?",
      factReply: "I hatch with grey feathers and become pink through pigments in my diet. Can you name another animal whose colour is linked to food?",
      responses: [
        "I often stand on one leg while resting, but both legs are perfectly useful. Ask me about balance, feathers, or flock life.",
        "My curved bill works upside down in the water to filter food. Would you design a tool shaped like that?"
      ]
    }
  },
  {
    id: "hornbill",
    name: "Rhinoceros Hornbill",
    sci: "Buceros rhinoceros",
    emoji: "🦜",
    fact: "The casque above a rhinoceros hornbill's bill helps its calls resonate through the forest.",
    lat: 1.4099,
    lng: 103.7920,
    park: "Bird Paradise",
    persona: {
      nickname: "Raja",
      trait: "a bold rainforest storyteller",
      voice: "resonant, proud, and generous",
      intro: "I'm Raja, a hornbill whose voice was made to travel through the canopy. What story shall the forest tell you?",
      food: "I enjoy forest fruits and may also eat insects or other small prey. Which fruit would you carry across the canopy?",
      home: "I travel through Southeast Asian rainforest canopies and depend on large trees for nesting. What makes an old tree valuable to wildlife?",
      factReply: "My hollow casque helps my calls resonate, rather like a natural sound chamber. Would you like to hear the forest answer?",
      responses: [
        "I help spread seeds after eating fruit, so my journeys can help the forest renew itself. Ask me about flight or forest trees.",
        "My large bill looks heavy, but its structure is lighter than it seems. What feature caught your eye first?"
      ]
    }
  },
  {
    id: "pangolin",
    name: "Sunda Pangolin",
    sci: "Manis javanica",
    emoji: "🦔",
    fact: "Pangolins are the only mammals covered in protective keratin scales and curl into a ball when threatened.",
    lat: 1.4020,
    lng: 103.7945,
    park: "Night Safari",
    persona: {
      nickname: "Keri",
      trait: "a shy nocturnal trail detective",
      voice: "careful, sincere, and quietly witty",
      intro: "I'm Keri, a night-time explorer who prefers curious questions to noisy footsteps. What would you like to uncover?",
      food: "I use my long sticky tongue to collect ants and termites. How would you search for a meal hidden underground?",
      home: "I am active mostly at night and shelter in burrows or tree hollows. Quiet forests give me places to forage safely.",
      factReply: "My scales are made of keratin, like human fingernails, and I curl into a ball for protection. What other natural armour can you think of?",
      responses: [
        "I follow scent trails at night and probe for ant or termite nests. Ask me about my tongue, claws, or scales.",
        "I am a mammal even though my protective scales may look reptilian. Which clue would help you classify me?"
      ]
    }
  }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { PARKS, ANIMALS };
}
