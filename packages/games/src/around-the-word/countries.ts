import { LETTERS, type Letter } from "./shared.ts";

/** What a stamp shows a picture of. */
export const KINDS = [
  "landmark",
  "museum",
  "temple",
  "castle",
  "mountain",
  "water",
  "bridge",
  "nature",
  "city",
] as const;
export type Kind = (typeof KINDS)[number];

export interface Attraction {
  name: string;
  kind: Kind;
}

/** One attraction for each letter tile that could be in the country. */
const ATTRACTIONS: Record<string, Partial<Record<Kind, readonly string[]>>> = {
  Australia: {
    landmark: ["Sydney Opera House", "Big Banana", "Flinders Street Station", "Port Arthur"],
    museum: ["Australian War Memorial", "MONA", "National Gallery of Victoria"],
    temple: ["St Mary's Cathedral"],
    mountain: [
      "Uluru",
      "Blue Mountains",
      "Kata Tjuta",
      "Cradle Mountain",
      "Kings Canyon",
      "Bungle Bungles",
    ],
    water: [
      "Great Barrier Reef",
      "Bondi Beach",
      "Twelve Apostles",
      "Whitsunday Islands",
      "Bay of Fires",
      "Ningaloo Reef",
      "Lake Hillier",
      "Wineglass Bay",
    ],
    bridge: ["Sydney Harbour Bridge"],
    nature: ["Daintree Rainforest", "Kakadu", "Kangaroo Island"],
  },
  Canada: {
    landmark: ["CN Tower", "Parliament Hill"],
    museum: ["Royal Ontario Museum", "National Gallery of Canada", "Museum for Human Rights"],
    temple: ["Notre-Dame Basilica"],
    castle: ["Château Frontenac", "Casa Loma"],
    mountain: ["Mount Logan", "Whistler", "Columbia Icefield"],
    water: [
      "Niagara Falls",
      "Lake Louise",
      "Moraine Lake",
      "Peggy's Cove",
      "Bay of Fundy",
      "Rideau Canal",
      "Tofino",
    ],
    bridge: ["Capilano Suspension Bridge", "Confederation Bridge"],
    nature: [
      "Stanley Park",
      "Butchart Gardens",
      "Algonquin Park",
      "Gros Morne",
      "Dinosaur Provincial Park",
    ],
    city: ["Old Montréal"],
  },
  Egypt: {
    landmark: [
      "Great Pyramid",
      "Great Sphinx",
      "Bent Pyramid",
      "Pyramid of Djoser",
      "Cairo Tower",
      "Colossi of Memnon",
    ],
    museum: ["Egyptian Museum", "Grand Egyptian Museum", "Library of Alexandria"],
    temple: [
      "Abu Simbel",
      "Karnak",
      "Luxor Temple",
      "Philae",
      "Temple of Hatshepsut",
      "Edfu Temple",
      "Kom Ombo",
      "Al-Azhar Mosque",
    ],
    castle: ["Cairo Citadel", "Qaitbay Citadel"],
    mountain: ["Mount Sinai", "Valley of the Kings", "White Desert"],
    water: ["Blue Hole", "Ras Muhammad", "Siwa Oasis"],
    city: ["Khan el-Khalili"],
  },
  France: {
    landmark: ["Eiffel Tower", "Arc de Triomphe", "Moulin Rouge"],
    museum: ["Louvre", "Musée d'Orsay", "Panthéon", "Palais Garnier"],
    temple: ["Notre-Dame", "Sacré-Cœur", "Mont-Saint-Michel", "Reims Cathedral", "Sainte-Chapelle"],
    castle: ["Versailles", "Carcassonne", "Chambord", "Chenonceau", "Palace of the Popes"],
    mountain: ["Mont Blanc", "Dune of Pilat"],
    water: ["French Riviera", "Étretat Cliffs", "Calanques", "Lake Annecy"],
    bridge: ["Pont du Gard", "Millau Viaduct"],
    nature: ["Verdon Gorge"],
  },
  India: {
    landmark: [
      "Taj Mahal",
      "India Gate",
      "Gateway of India",
      "Qutub Minar",
      "Charminar",
      "Hawa Mahal",
    ],
    museum: ["Victoria Memorial"],
    temple: [
      "Golden Temple",
      "Lotus Temple",
      "Meenakshi Temple",
      "Ajanta Caves",
      "Konark Sun Temple",
      "Khajuraho",
      "Sanchi Stupa",
    ],
    castle: ["Red Fort", "Amber Fort", "Mysore Palace", "Mehrangarh Fort"],
    water: ["Kerala Backwaters", "Goa Beaches", "Dal Lake", "Varanasi Ghats"],
    bridge: ["Howrah Bridge"],
    nature: ["Ranthambore", "Kaziranga"],
    city: ["Hampi"],
  },
  Italy: {
    landmark: ["Colosseum", "Leaning Tower of Pisa", "Trevi Fountain", "Pompeii", "Roman Forum"],
    museum: ["Uffizi Gallery", "Pantheon"],
    temple: [
      "Florence Cathedral",
      "Milan Cathedral",
      "St Mark's Basilica",
      "Valley of the Temples",
    ],
    castle: ["Castel Sant'Angelo", "Doge's Palace", "Castel del Monte"],
    mountain: ["Mount Etna", "Mount Vesuvius", "Dolomites"],
    water: ["Amalfi Coast", "Lake Como", "Cinque Terre", "Blue Grotto", "Grand Canal"],
    bridge: ["Rialto Bridge", "Ponte Vecchio"],
    nature: ["Boboli Gardens"],
    city: ["Matera"],
  },
  Japan: {
    landmark: ["Tokyo Tower", "Tokyo Skytree", "Hiroshima Peace Memorial", "Kamakura Buddha"],
    museum: ["Ghibli Museum"],
    temple: [
      "Fushimi Inari Shrine",
      "Kinkaku-ji",
      "Sensō-ji",
      "Itsukushima Shrine",
      "Tōdai-ji",
      "Kiyomizu-dera",
      "Meiji Shrine",
    ],
    castle: ["Himeji Castle", "Osaka Castle"],
    mountain: ["Mount Fuji"],
    water: ["Lake Ashi", "Okinawa Beaches", "Naruto Whirlpools"],
    bridge: ["Kintai Bridge"],
    nature: ["Arashiyama Bamboo Grove", "Nara Park", "Kenroku-en Garden", "Jigokudani Monkey Park"],
    city: ["Shirakawa-gō", "Dotonbori", "Gion"],
  },
  Mexico: {
    landmark: [
      "Chichén Itzá",
      "Teotihuacán",
      "Angel of Independence",
      "Uxmal",
      "Tulum",
      "Monte Albán",
      "Palenque",
    ],
    museum: ["Frida Kahlo Museum", "Palace of Fine Arts", "Anthropology Museum", "Soumaya Museum"],
    temple: ["Metropolitan Cathedral", "Basilica of Guadalupe", "Puebla Cathedral"],
    castle: ["Chapultepec Castle"],
    mountain: ["Popocatépetl", "Copper Canyon", "Hierve el Agua"],
    water: [
      "Cancún Beaches",
      "Cozumel Reefs",
      "Arch of Cabo San Lucas",
      "Ik Kil Cenote",
      "Xochimilco",
    ],
    nature: ["Monarch Butterfly Reserve"],
    city: ["Guanajuato", "San Miguel de Allende"],
  },
};

export const COUNTRIES: readonly string[] = Object.keys(ATTRACTIONS);

export function attractionsIn(country: string): Attraction[] {
  const byKind = ATTRACTIONS[country] ?? {};
  return KINDS.flatMap((kind) => (byKind[kind] ?? []).map((name) => ({ name, kind })));
}

/** What a tile's stamp shows while the tile is in a country. It changes when the tile moves. */
export function attractionAt(country: string, letter: Letter): Attraction {
  const attraction = attractionsIn(country)[LETTERS.indexOf(letter)];
  if (!attraction) throw new Error(`Nothing to see in ${country} for ${letter}`);
  return attraction;
}
