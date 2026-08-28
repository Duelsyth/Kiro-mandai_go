// Mandai Go — virtual animals placed at real exhibit locations.
// Coordinates are approximate points around Mandai Wildlife Reserve, Singapore.
// Each animal appears on the map; walk near it (GPS) to trigger an encounter.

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
    fact: "Orangutans are master tool-users. They use leaves as umbrellas and sticks to fish termites out of nests.",
    lat: 1.4043,
    lng: 103.7930,
    park: "Singapore Zoo"
  },
  {
    id: "whitetiger",
    name: "White Tiger",
    sci: "Panthera tigris",
    emoji: "🐅",
    fact: "A tiger's roar can be heard up to 3 km away. No two tigers share the same stripe pattern.",
    lat: 1.4051,
    lng: 103.7905,
    park: "Singapore Zoo"
  },
  {
    id: "proboscis",
    name: "Proboscis Monkey",
    sci: "Nasalis larvatus",
    emoji: "🐒",
    fact: "Their big noses amplify calls and attract mates. They are also strong swimmers with webbed feet.",
    lat: 1.4030,
    lng: 103.7918,
    park: "Singapore Zoo"
  },
  {
    id: "redpanda",
    name: "Red Panda",
    sci: "Ailurus fulgens",
    emoji: "🐼",
    fact: "Red pandas use their bushy tails as blankets in the cold. They share a 'false thumb' with giant pandas.",
    lat: 1.4062,
    lng: 103.7889,
    park: "River Wonders"
  },
  {
    id: "manatee",
    name: "Amazon Manatee",
    sci: "Trichechus inunguis",
    emoji: "🦭",
    fact: "Manatees are gentle giants that can eat a tenth of their body weight in plants every day.",
    lat: 1.4075,
    lng: 103.7902,
    park: "River Wonders"
  },
  {
    id: "flamingo",
    name: "Greater Flamingo",
    sci: "Phoenicopterus roseus",
    emoji: "🦩",
    fact: "Flamingos are born grey. They turn pink from pigments in the shrimp and algae they eat.",
    lat: 1.4088,
    lng: 103.7935,
    park: "Bird Paradise"
  },
  {
    id: "hornbill",
    name: "Rhinoceros Hornbill",
    sci: "Buceros rhinoceros",
    emoji: "🦜",
    fact: "The hollow 'horn' on its head, called a casque, acts like a resonating chamber for its loud calls.",
    lat: 1.4099,
    lng: 103.7920,
    park: "Bird Paradise"
  },
  {
    id: "pangolin",
    name: "Sunda Pangolin",
    sci: "Manis javanica",
    emoji: "🦔",
    fact: "Pangolins are the only mammals covered in scales, and they roll into a tight ball when threatened.",
    lat: 1.4020,
    lng: 103.7945,
    park: "Night Safari"
  }
];
