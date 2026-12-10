// Catálogo fijo: estrellas brillantes (J2000: AR en horas, Dec en grados, magnitud),
// figuras para orientarse y lluvias de meteoros anuales (IMO).
export const ESTRELLAS = {
  sirio: ["Sirio", 6.7525, -16.716, -1.46],
  canopo: ["Canopo", 6.3992, -52.696, -0.74],
  arturo: ["Arturo", 14.261, 19.182, -0.05],
  rigilkent: ["Alfa Centauri", 14.66, -60.835, -0.27],
  vega: ["Vega", 18.6156, 38.784, 0.03],
  capella: ["Capella", 5.2782, 45.998, 0.08],
  rigel: ["Rigel", 5.2423, -8.202, 0.13],
  procion: ["Proción", 7.655, 5.225, 0.34],
  achernar: ["Achernar", 1.6286, -57.237, 0.46],
  betelgeuse: ["Betelgeuse", 5.9195, 7.407, 0.5],
  hadar: ["Hadar", 14.0637, -60.373, 0.61],
  altair: ["Altair", 19.8464, 8.868, 0.77],
  acrux: ["Ácrux", 12.4433, -63.099, 0.77],
  aldebaran: ["Aldebarán", 4.5987, 16.509, 0.85],
  spica: ["Espiga", 13.4199, -11.161, 0.97],
  antares: ["Antares", 16.4901, -26.432, 1.09],
  polux: ["Pólux", 7.7553, 28.026, 1.14],
  fomalhaut: ["Fomalhaut", 22.9608, -29.622, 1.16],
  deneb: ["Deneb", 20.6905, 45.28, 1.25],
  mimosa: ["Mimosa", 12.7954, -59.689, 1.25],
  regulo: ["Régulo", 10.1395, 11.967, 1.35],
  castor: ["Cástor", 7.5767, 31.888, 1.58],
  gacrux: ["Gacrux", 12.5194, -57.113, 1.63],
  bellatrix: ["Bellatrix", 5.4189, 6.35, 1.64],
  alnilam: ["Alnilam", 5.6036, -1.202, 1.69],
  alnitak: ["Alnitak", 5.6793, -1.943, 1.77],
  mintaka: ["Mintaka", 5.5334, -0.299, 2.23],
  saiph: ["Saiph", 5.7959, -9.67, 2.06],
  deltacru: ["Delta Crucis", 12.2524, -58.749, 2.79],
  polar: ["Polaris (estrella polar)", 2.5302, 89.264, 1.98],
  dubhe: ["Dubhe", 11.0621, 61.751, 1.79],
  merak: ["Merak", 11.0307, 56.382, 2.37],
  phecda: ["Phecda", 11.8972, 53.695, 2.44],
  megrez: ["Megrez", 12.2571, 57.033, 3.31],
  alioth: ["Alioth", 12.9005, 55.96, 1.77],
  mizar: ["Mizar", 13.3988, 54.925, 2.27],
  alkaid: ["Alkaid", 13.7923, 49.313, 1.86],
  shaula: ["Shaula", 17.5601, -37.104, 1.62],
  sargas: ["Sargas", 17.6219, -42.998, 1.86],
  dschubba: ["Dschubba", 16.0056, -22.622, 2.29],
  kaus: ["Kaus Australis", 18.4029, -34.385, 1.85],
  pleyades: ["Pléyades (cúmulo)", 3.7914, 24.105, 1.6],
};

// Nombres en el mapa solo para las más útiles al orientarse.
export const CON_NOMBRE = new Set(["sirio", "canopo", "arturo", "vega", "capella", "rigel", "betelgeuse", "aldebaran", "antares", "polar", "acrux", "spica", "procion", "altair", "pleyades", "fomalhaut", "regulo", "rigilkent"]);

export const FIGURAS = [
  { n: "Orión", l: [["betelgeuse", "bellatrix"], ["bellatrix", "mintaka"], ["betelgeuse", "alnitak"], ["mintaka", "alnilam"], ["alnilam", "alnitak"], ["alnitak", "saiph"], ["mintaka", "rigel"]] },
  { n: "Osa Mayor (el Cazo)", l: [["dubhe", "merak"], ["merak", "phecda"], ["phecda", "megrez"], ["megrez", "dubhe"], ["megrez", "alioth"], ["alioth", "mizar"], ["mizar", "alkaid"]] },
  { n: "Cruz del Sur", l: [["acrux", "gacrux"], ["mimosa", "deltacru"]] },
  { n: "Escorpión", l: [["dschubba", "antares"], ["antares", "sargas"], ["sargas", "shaula"]] },
  { n: "Géminis", l: [["castor", "polux"]] },
];

// Lluvias de meteoros: máximo aproximado (mes, día), THZ (tasa horaria cenital, IMO),
// radiante (AR horas, Dec grados) y velocidad. Las fechas cambian ±1 día cada año.
export const LLUVIAS = [
  { n: "Cuadrántidas", m: 1, d: 4, thz: 80, ra: 15.33, dec: 49.5, v: "media", nota: "Máximo muy corto (unas horas). Su radiante solo sube bien antes del alba." },
  { n: "Líridas", m: 4, d: 22, thz: 18, ra: 18.07, dec: 33.3, v: "media" },
  { n: "Eta Acuáridas", m: 5, d: 6, thz: 50, ra: 22.53, dec: -1, v: "muy rápidas", nota: "Restos del cometa Halley. Se ven mejor desde el trópico que desde el norte, antes del alba." },
  { n: "Delta Acuáridas del sur", m: 7, d: 30, thz: 25, ra: 22.67, dec: -16.4, v: "lentas", nota: "Muy favorables desde el Caribe: el radiante sube alto." },
  { n: "Perseidas", m: 8, d: 13, thz: 100, ra: 3.2, dec: 58, v: "muy rápidas", nota: "La más popular del año. Desde el Caribe su radiante sube menos que en EE. UU., así que se ven algo menos." },
  { n: "Dracónidas", m: 10, d: 8, thz: 10, ra: 17.47, dec: 55.8, v: "lentas", nota: "Normalmente débil; algunos años sorprende. Mejor al anochecer." },
  { n: "Oriónidas", m: 10, d: 22, thz: 20, ra: 6.4, dec: 15.5, v: "muy rápidas", nota: "También del cometa Halley." },
  { n: "Leónidas", m: 11, d: 17, thz: 15, ra: 10.27, dec: 21.6, v: "muy rápidas" },
  { n: "Gemínidas", m: 12, d: 14, thz: 150, ra: 7.47, dec: 32.5, v: "medias", nota: "La mejor del año: muchas y brillantes, visibles desde las 9 de la noche." },
  { n: "Úrsidas", m: 12, d: 22, thz: 10, ra: 14.47, dec: 75.3, v: "media", nota: "Radiante muy al norte: desde el Caribe se ven pocas." },
];

export const PLANETAS = [
  { id: "Venus", n: "Venus", c: "#fff4c8" },
  { id: "Jupiter", n: "Júpiter", c: "#ffe0ad" },
  { id: "Mars", n: "Marte", c: "#ff8a5c" },
  { id: "Saturn", n: "Saturno", c: "#efd889" },
  { id: "Mercury", n: "Mercurio", c: "#d8d0c2" },
];
