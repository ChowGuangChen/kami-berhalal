// Location data for the uplift estimate (phase 3). OWNER: chow.
// Sources (all DOSM, read 5 Dec 2026):
// - Religion by state: Census 2020 via OpenDOSM Kawasanku, https://open.dosm.gov.my/dashboard/kawasanku
// - Ethnicity of citizens and share of non-citizens by parliamentary seat: same dashboard (data as of 2024)
// - District ethnic mix: ./districts.ts (2026 estimates)

/** Census 2020: % of residents who are Muslim, by state. */
export const STATE_MUSLIM_PCT: Record<string, number> = {
  Johor: 59.7, Kedah: 78.5, Kelantan: 95.5, Melaka: 68.9, "Negeri Sembilan": 62.6, Pahang: 76.5,
  "Pulau Pinang": 45.5, Perak: 57.9, Perlis: 87.8, Selangor: 61.1, Terengganu: 97.3, Sabah: 69.6,
  Sarawak: 34.2, "W.P. Kuala Lumpur": 45.3, "W.P. Labuan": 77.2, "W.P. Putrajaya": 97.2,
};

/** Parliamentary seats in the Klang Valley: [state, seat, population, % bumiputera, % Chinese, % Indian, % other (of citizens), % non-citizen]. */
export type SeatRow = [string, string, number, number, number, number, number, number];
export const SEATS: SeatRow[] = [
  ["Selangor", "P.092 Sabak Bernam", 48104, 84.2, 11.0, 4.6, 0.2, 2.2],
  ["Selangor", "P.093 Sungai Besar", 58955, 70.2, 26.3, 3.3, 0.3, 5.5],
  ["Selangor", "P.094 Hulu Selangor", 239978, 75.3, 11.4, 12.8, 0.5, 3.9],
  ["Selangor", "P.095 Tanjong Karang", 59862, 78.2, 13.0, 8.5, 0.4, 3.8],
  ["Selangor", "P.096 Kuala Selangor", 171266, 79.8, 7.6, 12.3, 0.3, 5.6],
  ["Selangor", "P.097 Selayang", 363289, 61.5, 21.6, 15.1, 1.8, 6.6],
  ["Selangor", "P.098 Gombak", 349207, 79.6, 10.1, 8.4, 1.9, 7.8],
  ["Selangor", "P.099 Ampang", 204469, 67.1, 24.5, 7.3, 1.1, 9.0],
  ["Selangor", "P.100 Pandan", 227413, 51.6, 40.2, 7.4, 0.8, 7.8],
  ["Selangor", "P.101 Hulu Langat", 347569, 71.7, 19.5, 8.4, 0.4, 4.0],
  ["Selangor", "P.102 Bangi", 687609, 62.2, 28.7, 8.4, 0.6, 9.6],
  ["Selangor", "P.103 Puchong", 375181, 49.4, 41.0, 8.7, 0.9, 9.5],
  ["Selangor", "P.104 Subang", 478154, 36.8, 48.9, 13.4, 0.8, 9.7],
  ["Selangor", "P.105 Petaling Jaya", 362290, 52.0, 32.4, 14.7, 0.9, 10.5],
  ["Selangor", "P.106 Damansara", 468939, 33.7, 57.8, 7.7, 0.9, 6.8],
  ["Selangor", "P.107 Sungai Buloh", 347092, 71.2, 20.7, 7.6, 0.6, 7.9],
  ["Selangor", "P.108 Shah Alam", 438745, 74.5, 17.0, 8.0, 0.5, 9.1],
  ["Selangor", "P.109 Kapar", 314033, 77.9, 10.7, 10.9, 0.5, 10.8],
  ["Selangor", "P.110 Klang", 297837, 41.1, 37.3, 20.1, 1.5, 8.9],
  ["Selangor", "P.111 Kota Raja", 523094, 50.5, 26.4, 22.5, 0.6, 8.4],
  ["Selangor", "P.112 Kuala Langat", 247093, 67.3, 19.9, 12.4, 0.4, 3.8],
  ["Selangor", "P.113 Sepang", 384244, 71.3, 18.4, 9.4, 0.9, 9.9],
  ["W.P. Kuala Lumpur", "P.114 Kepong", 106199, 20.2, 72.9, 6.3, 0.6, 17.0],
  ["W.P. Kuala Lumpur", "P.115 Batu", 219132, 56.6, 30.1, 12.9, 0.4, 21.3],
  ["W.P. Kuala Lumpur", "P.116 Wangsa Maju", 215600, 61.7, 30.6, 7.0, 0.8, 9.4],
  ["W.P. Kuala Lumpur", "P.117 Segambut", 253715, 32.4, 55.8, 10.7, 1.2, 14.1],
  ["W.P. Kuala Lumpur", "P.118 Setiawangsa", 147095, 69.7, 21.4, 8.5, 0.4, 4.4],
  ["W.P. Kuala Lumpur", "P.119 Titiwangsa", 122096, 67.7, 23.3, 7.6, 1.4, 12.5],
  ["W.P. Kuala Lumpur", "P.120 Bukit Bintang", 120529, 27.1, 56.5, 15.5, 1.0, 21.3],
  ["W.P. Kuala Lumpur", "P.121 Lembah Pantai", 148094, 59.1, 26.2, 13.8, 0.9, 6.8],
  ["W.P. Kuala Lumpur", "P.122 Seputeh", 322511, 31.1, 57.3, 11.2, 0.4, 3.8],
  ["W.P. Kuala Lumpur", "P.123 Cheras", 135823, 32.2, 59.6, 7.6, 0.7, 8.8],
  ["W.P. Kuala Lumpur", "P.124 Bandar Tun Razak", 191318, 67.9, 23.4, 8.3, 0.4, 3.2],
  ["W.P. Putrajaya", "P.125 Putrajaya", 109202, 97.9, 0.6, 1.2, 0.2, 2.6],
];

/**
 * Food places mapped in OpenStreetMap within 1.5 km of APU, Technology Park Malaysia, Bukit Jalil
 * (3.0553, 101.7006), fetched 5 Dec 2026 through the Overpass API. OSM misses many small stalls,
 * so use the share, not the count. Counted as halal: JAKIM-certified chains, Malay / Arab / Indonesian
 * restaurants and Malay food courts. Unclear cafes counted as not halal, so the share is a floor.
 */
export const BUKIT_JALIL_OSM = {
  source: "https://www.openstreetmap.org/#map=15/3.0553/101.7006",
  radiusKm: 1.5,
  mapped: 37,
  halal: 24, // 12 JAKIM-certified chain outlets, 9 Malay / Indonesian / Arab / mamak restaurants, 3 food courts
  examples: ["KFC", "McDonald's", "Burger King", "Pizza Hut", "Subway", "Domino's", "Texas Chicken", "Jollibee", "4Fingers", "Abah & Sons", "Nasi Kak Wok", "Ayam Gepuk Pak Gembus", "JR Bistro", "Medan Selera Serdang"],
};
