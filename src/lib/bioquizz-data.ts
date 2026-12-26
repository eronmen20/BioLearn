export type BioQuizzArenaId = "pinang" | "jukung" | "tambang" | "karung";
export type BioQuizzMode = "duel" | "solo";
export type BioQuizzCharId = "putra" | "putri";
export type BioQuizzSourceKind = "bioquizz_set" | "bab_quiz" | "custom_local";

export interface BioQuizzSet {
  id: number;
  slug: string;
  title_id: string;
  title_en: string;
  description_id: string;
  description_en: string;
  bab_id: string | null;
  badge: string;
  is_active: boolean;
  sort_order: number;
  question_count?: number;
}

export interface BioQuizzPlayQuestion {
  /** Unique identifier within the active deck */
  uid: string;
  /** DB row id when source is bioquizz_set or bab_quiz; undefined for local custom */
  dbId?: number;
  source: BioQuizzSourceKind;
  question_id: string;
  question_en: string;
  /** Options with original index (used when verifying bab_quiz server-side) */
  options_id: { text: string; origIndex: number }[];
  options_en: { text: string; origIndex: number }[];
  /** Populated ONLY for local custom questions (not sent by DB endpoints) */
  localCorrectText?: string;
}

export interface LocalCustomQuestion {
  q: string;
  correct: string;
  distractors: string[];
}

export interface ArenaMeta {
  id: BioQuizzArenaId;
  nameId: string;
  nameEn: string;
  badgeId?: string;
  badgeEn?: string;
  descId: string;
  descEn: string;
  thumb: string;
}

export const BIOQUIZZ_ARENAS: ArenaMeta[] = [
  {
    id: "pinang",
    nameId: "Panjat Pinang",
    nameEn: "Greasy Pole Climb",
    badgeId: "Favorit",
    badgeEn: "Popular",
    descId: "Panjat tiang licin & klik langsung hadiah di roda puncak saat berhasil menang!",
    descEn: "Climb the slippery pole & pick a prize from the top wheel when you win!",
    thumb: "/games/bioquizz/thumb-pinang.jpg",
  },
  {
    id: "jukung",
    nameId: "Balap Jukung",
    nameEn: "Jukung Boat Race",
    badgeId: "Nusantara",
    badgeEn: "Traditional",
    descId: "2 perahu dayung pesisir beradu cepat membelah ombak menuju garis finish.",
    descEn: "Two coastal rowing boats race across the waves toward the finish line.",
    thumb: "/games/bioquizz/thumb-jukung.jpg",
  },
  {
    id: "tambang",
    nameId: "Tarik Tambang",
    nameEn: "Tug of War",
    descId: "2 regu saling tarik tali melewati garis tengah dengan menjawab soal lebih cepat!",
    descEn: "Two teams pull the rope across the center line by answering faster!",
    thumb: "/games/bioquizz/thumb-tambang.jpg",
  },
  {
    id: "karung",
    nameId: "Balap Karung",
    nameEn: "Sack Race",
    descId: "Melompat ceria di dalam karung goni menuju pita garis finish kemenangan.",
    descEn: "Hop in a gunny sack toward the victory finish tape.",
    thumb: "/games/bioquizz/thumb-karung.jpg",
  },
];

export const CLIMB_SPRITES: Record<
  BioQuizzCharId,
  { w: number; h: number; poleCenterX: number; src: string; previewSrc: string; labelId: string; labelEn: string }
> = {
  putra: {
    w: 159,
    h: 270,
    poleCenterX: 53.79,
    src: "/games/bioquizz/climb-putra.png",
    previewSrc: "/games/bioquizz/char-putra.png",
    labelId: "Pemanjat Putra",
    labelEn: "Male Climber",
  },
  putri: {
    w: 153,
    h: 270,
    poleCenterX: 105.35,
    src: "/games/bioquizz/climb-putri.png",
    previewSrc: "/games/bioquizz/char-putri.png",
    labelId: "Pemanjat Putri",
    labelEn: "Female Climber",
  },
};

export const PINANG_PRIZES = [
  { id: "sepeda", icon: "🚲", nameId: "Sepeda Mini", nameEn: "Mini Bicycle" },
  { id: "kado", icon: "🎁", nameId: "Kado Emas", nameEn: "Golden Gift" },
  { id: "kipas", icon: "🌀", nameId: "Kipas Angin", nameEn: "Electric Fan" },
  { id: "tas", icon: "🎒", nameId: "Tas Ransel", nameEn: "Backpack" },
  { id: "bola", icon: "⚽", nameId: "Bola Juara", nameEn: "Champion Ball" },
  { id: "piala", icon: "🏆", nameId: "Piala Emas", nameEn: "Golden Trophy" },
];

export const BUILTIN_TRANSPOR_PASIF_SET: BioQuizzSet = {
  id: 0,
  slug: "transpor-pasif",
  title_id: "Asesmen Formatif: Transpor Pasif",
  title_en: "Formative Assessment: Passive Transport",
  description_id:
    "15 soal pilihan ganda tentang membran selektif permeabel, difusi, osmosis, krenasi, lisis, dan plasmolisis.",
  description_en:
    "15 multiple-choice questions on selectively permeable membranes, diffusion, osmosis, crenation, lysis, and plasmolysis.",
  bab_id: "sel",
  badge: "Transpor Membran",
  is_active: true,
  sort_order: 1,
  question_count: 15,
};

export const BUILTIN_TRANSPOR_PASIF_QUESTIONS: LocalCustomQuestion[] = [
  {
    q: "Membran plasma bersifat selektif permeabel dalam mengatur keluar masuknya zat. Tujuan utama mekanisme transpor membran tersebut adalah...",
    correct: "menjaga keseimbangan kondisi internal sel (homeostasis)",
    distractors: [
      "memperbesar ukuran dinding sel agar tidak layu",
      "menghentikan seluruh pergerakan air masuk ke sel",
      "mengubah zat sisa metabolisme menjadi energi ATP",
    ],
  },
  {
    q: "Perbedaan utama transpor pasif dibandingkan transpor aktif adalah transpor pasif...",
    correct: "tidak membutuhkan ATP dan bergerak dari konsentrasi tinggi ke rendah",
    distractors: [
      "membutuhkan ATP dan bergerak dari konsentrasi rendah ke tinggi",
      "selalu memerlukan energi panas agar partikel dapat bergerak",
      "hanya memindahkan zat padat berukuran besar ke luar sel",
    ],
  },
  {
    q: "Pada larutan air laut atau air garam, komponen yang berperan sebagai zat pelarut adalah...",
    correct: "air",
    distractors: ["garam", "mineral padat", "glukosa"],
  },
  {
    q: "Peristiwa difusi merupakan pergerakan acak partikel zat terlarut melintasi membran sel dengan arah...",
    correct: "dari konsentrasi tinggi ke rendah hingga seimbang",
    distractors: [
      "dari konsentrasi rendah ke tinggi memakai energi ATP",
      "selalu masuk ke dalam sel tanpa bisa keluar lagi",
      "hanya terjadi pada molekul air melalui membran",
    ],
  },
  {
    q: "Contoh peristiwa difusi sederhana yang berlangsung alami di dalam tubuh manusia adalah...",
    correct: "pertukaran gas oksigen dan karbon dioksida dalam darah",
    distractors: [
      "perpindahan glukosa ke dalam sel lewat protein transpor",
      "keluarnya air dari sel darah merah di air laut",
      "pecahnya sel darah merah di lingkungan hipotonik",
    ],
  },
  {
    q: "Perpindahan molekul glukosa ke dalam sel tidak membutuhkan energi, tetapi memerlukan bantuan protein transpor. Mekanisme ini disebut...",
    correct: "difusi terfasilitasi",
    distractors: ["difusi sederhana", "osmosis", "transpor aktif"],
  },
  {
    q: "Osmosis adalah peristiwa perpindahan zat pelarut (air) melalui membran semipermeabel dengan arah dari...",
    correct: "larutan hipotonik menuju larutan hipertonik",
    distractors: [
      "larutan hipertonik menuju larutan hipotonik",
      "larutan isotonik menuju larutan hipotonik",
      "konsentrasi zat terlarut tinggi ke rendah",
    ],
  },
  {
    q: "Jika sebuah sel ditempatkan dalam larutan hipertonik (zat terlarut di luar sel lebih pekat), arah perpindahan air melalui membran adalah...",
    correct: "air keluar dari dalam sel menuju larutan di luar sel",
    distractors: [
      "air masuk dari luar sel menuju ke dalam sitoplasma",
      "garam dari luar sel masuk menggantikan seluruh air sel",
      "tidak ada perpindahan air maupun zat terlarut",
    ],
  },
  {
    q: "Tiga sampel sel hewan direndam pada larutan berbeda: sel 1 mengerut (krenasi), sel 2 normal, dan sel 3 pecah (lisis). Sifat ketiga larutan secara berurutan adalah...",
    correct: "hipertonik, isotonik, dan hipotonik",
    distractors: [
      "hipotonik, isotonik, dan hipertonik",
      "isotonik, hipertonik, dan hipotonik",
      "hipertonik, hipotonik, dan isotonik",
    ],
  },
  {
    q: "Sel hewan yang berada di dalam larutan isotonik akan tetap mempertahankan bentuknya yang normal karena...",
    correct: "perpindahan air masuk dan keluar sel berlangsung seimbang",
    distractors: [
      "membran plasma menutup total sehingga air berhenti bergerak",
      "sel hewan memiliki dinding sel kaku penahan tekanan air",
      "sel hewan memakai ATP untuk membuang kelebihan air",
    ],
  },
  {
    q: "Ketika sel tumbuhan kehilangan banyak air di lingkungan hipertonik, sel menyusut dan tanaman menjadi layu. Peristiwa ini disebut...",
    correct: "plasmolisis",
    distractors: ["krenasi", "lisis", "homeostasis"],
  },
  {
    q: "Di dalam air tawar (hipotonik), sel hewan dapat pecah (lisis), sedangkan sel tumbuhan tidak pecah karena...",
    correct: "memiliki dinding sel yang kaku dan memberi bentuk tetap",
    distractors: [
      "tidak memiliki membran semipermeabel untuk melewatkan air",
      "air tawar bersifat hipertonik bagi semua sel tumbuhan",
      "sel tumbuhan memakai transpor aktif untuk membuang air",
    ],
  },
  {
    q: "Pada kasus nelayan di Bontang yang hilang 10 hari dan meminum air laut, ia justru mengalami dehidrasi berat karena...",
    correct: "air laut bersifat hipertonik dan menarik air keluar sel secara osmosis",
    distractors: [
      "air laut bersifat hipotonik hingga sel membengkak dan lisis",
      "air laut bersifat isotonik sehingga tidak terserap oleh sel",
      "garam air laut berperan sebagai pelarut yang mengencerkan darah",
    ],
  },
  {
    q: "Saat seseorang meminum air laut, kadar garam darah meningkat menjadi lebih pekat dari cairan sel. Dampak pada sel-sel tubuh adalah...",
    correct: "air sel tertarik keluar secara osmosis hingga sel mengerut (krenasi)",
    distractors: [
      "air masuk deras ke dalam sel hingga sel pecah (lisis)",
      "sel mengalami plasmolisis karena dinding selnya terlepas",
      "glukosa dalam darah keluar meninggalkan sel lewat protein transpor",
    ],
  },
  {
    q: "Pada kasus banjir rob yang merendam 55 hektare sawah di Bantul, tanaman sayur tampak layu dan gagal panen meski terendam air karena...",
    correct: "air rob hipertonik sehingga air akar keluar dan sel mengalami plasmolisis",
    distractors: [
      "air rob hipotonik sehingga sel akar menyerap air berlebih hingga lisis",
      "air rob isotonik sehingga akar tidak dapat melakukan difusi oksigen",
      "dinding sel akar larut oleh air pasang sehingga tanaman layu",
    ],
  },
];
