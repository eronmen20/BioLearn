-- Migrasi: BioQuizz — Arena Kuis Interaktif Multi-Topik
-- Tabel bioquizz_sets (paket soal) & bioquizz_questions (butir soal).
-- Jalankan di Supabase SQL Editor. Aman dijalankan berulang.

CREATE TABLE IF NOT EXISTS public.bioquizz_sets (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  description_id TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  bab_id TEXT,
  badge TEXT NOT NULL DEFAULT 'BioQuizz',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bioquizz_questions (
  id BIGSERIAL PRIMARY KEY,
  set_id BIGINT NOT NULL REFERENCES public.bioquizz_sets(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  question_en TEXT NOT NULL DEFAULT '',
  correct_answer_id TEXT NOT NULL,
  correct_answer_en TEXT NOT NULL DEFAULT '',
  distractors_id JSONB NOT NULL DEFAULT '[]'::jsonb,
  distractors_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation_id TEXT NOT NULL DEFAULT '',
  explanation_en TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bioquizz_sets_slug ON public.bioquizz_sets(slug);
CREATE INDEX IF NOT EXISTS idx_bioquizz_sets_active ON public.bioquizz_sets(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_bioquizz_questions_set ON public.bioquizz_questions(set_id, sort_order);

ALTER TABLE public.bioquizz_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bioquizz_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bioquizz_sets_public_read" ON public.bioquizz_sets;
CREATE POLICY "bioquizz_sets_public_read" ON public.bioquizz_sets
  FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "bioquizz_sets_admin_all" ON public.bioquizz_sets;
CREATE POLICY "bioquizz_sets_admin_all" ON public.bioquizz_sets
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "bioquizz_questions_admin_all" ON public.bioquizz_questions;
CREATE POLICY "bioquizz_questions_admin_all" ON public.bioquizz_questions
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Seed paket perdana: Transpor Pasif (15 soal asesmen formatif)
INSERT INTO public.bioquizz_sets (slug, title_id, title_en, description_id, description_en, bab_id, badge, is_active, sort_order)
VALUES (
  'transpor-pasif',
  'Asesmen Formatif: Transpor Pasif',
  'Formative Assessment: Passive Transport',
  '15 soal pilihan ganda tentang membran selektif permeabel, difusi, osmosis, krenasi, lisis, dan plasmolisis.',
  '15 multiple-choice questions on selectively permeable membranes, diffusion, osmosis, crenation, lysis, and plasmolysis.',
  'sel',
  'Transpor Membran',
  true,
  1
)
ON CONFLICT (slug) DO NOTHING;

DO $$
DECLARE
  v_set_id BIGINT;
  v_count INTEGER;
BEGIN
  SELECT id INTO v_set_id FROM public.bioquizz_sets WHERE slug = 'transpor-pasif';
  IF v_set_id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_count FROM public.bioquizz_questions WHERE set_id = v_set_id;
    IF v_count = 0 THEN
      INSERT INTO public.bioquizz_questions (set_id, question_id, correct_answer_id, distractors_id, sort_order) VALUES
      (v_set_id, 'Membran plasma bersifat selektif permeabel dalam mengatur keluar masuknya zat. Tujuan utama mekanisme transpor membran tersebut adalah...', 'menjaga keseimbangan kondisi internal sel (homeostasis)', '["memperbesar ukuran dinding sel agar tidak layu", "menghentikan seluruh pergerakan air masuk ke sel", "mengubah zat sisa metabolisme menjadi energi ATP"]'::jsonb, 1),
      (v_set_id, 'Perbedaan utama transpor pasif dibandingkan transpor aktif adalah transpor pasif...', 'tidak membutuhkan ATP dan bergerak dari konsentrasi tinggi ke rendah', '["membutuhkan ATP dan bergerak dari konsentrasi rendah ke tinggi", "selalu memerlukan energi panas agar partikel dapat bergerak", "hanya memindahkan zat padat berukuran besar ke luar sel"]'::jsonb, 2),
      (v_set_id, 'Pada larutan air laut atau air garam, komponen yang berperan sebagai zat pelarut adalah...', 'air', '["garam", "mineral padat", "glukosa"]'::jsonb, 3),
      (v_set_id, 'Peristiwa difusi merupakan pergerakan acak partikel zat terlarut melintasi membran sel dengan arah...', 'dari konsentrasi tinggi ke rendah hingga seimbang', '["dari konsentrasi rendah ke tinggi memakai energi ATP", "selalu masuk ke dalam sel tanpa bisa keluar lagi", "hanya terjadi pada molekul air melalui membran"]'::jsonb, 4),
      (v_set_id, 'Contoh peristiwa difusi sederhana yang berlangsung alami di dalam tubuh manusia adalah...', 'pertukaran gas oksigen dan karbon dioksida dalam darah', '["perpindahan glukosa ke dalam sel lewat protein transpor", "keluarnya air dari sel darah merah di air laut", "pecahnya sel darah merah di lingkungan hipotonik"]'::jsonb, 5),
      (v_set_id, 'Perpindahan molekul glukosa ke dalam sel tidak membutuhkan energi, tetapi memerlukan bantuan protein transpor. Mekanisme ini disebut...', 'difusi terfasilitasi', '["difusi sederhana", "osmosis", "transpor aktif"]'::jsonb, 6),
      (v_set_id, 'Osmosis adalah peristiwa perpindahan zat pelarut (air) melalui membran semipermeabel dengan arah dari...', 'larutan hipotonik menuju larutan hipertonik', '["larutan hipertonik menuju larutan hipotonik", "larutan isotonik menuju larutan hipotonik", "konsentrasi zat terlarut tinggi ke rendah"]'::jsonb, 7),
      (v_set_id, 'Jika sebuah sel ditempatkan dalam larutan hipertonik (zat terlarut di luar sel lebih pekat), arah perpindahan air melalui membran adalah...', 'air keluar dari dalam sel menuju larutan di luar sel', '["air masuk dari luar sel menuju ke dalam sitoplasma", "garam dari luar sel masuk menggantikan seluruh air sel", "tidak ada perpindahan air maupun zat terlarut"]'::jsonb, 8),
      (v_set_id, 'Tiga sampel sel hewan direndam pada larutan berbeda: sel 1 mengerut (krenasi), sel 2 normal, dan sel 3 pecah (lisis). Sifat ketiga larutan secara berurutan adalah...', 'hipertonik, isotonik, dan hipotonik', '["hipotonik, isotonik, dan hipertonik", "isotonik, hipertonik, dan hipotonik", "hipertonik, hipotonik, dan isotonik"]'::jsonb, 9),
      (v_set_id, 'Sel hewan yang berada di dalam larutan isotonik akan tetap mempertahankan bentuknya yang normal karena...', 'perpindahan air masuk dan keluar sel berlangsung seimbang', '["membran plasma menutup total sehingga air berhenti bergerak", "sel hewan memiliki dinding sel kaku penahan tekanan air", "sel hewan memakai ATP untuk membuang kelebihan air"]'::jsonb, 10),
      (v_set_id, 'Ketika sel tumbuhan kehilangan banyak air di lingkungan hipertonik, sel menyusut dan tanaman menjadi layu. Peristiwa ini disebut...', 'plasmolisis', '["krenasi", "lisis", "homeostasis"]'::jsonb, 11),
      (v_set_id, 'Di dalam air tawar (hipotonik), sel hewan dapat pecah (lisis), sedangkan sel tumbuhan tidak pecah karena...', 'memiliki dinding sel yang kaku dan memberi bentuk tetap', '["tidak memiliki membran semipermeabel untuk melewatkan air", "air tawar bersifat hipertonik bagi semua sel tumbuhan", "sel tumbuhan memakai transpor aktif untuk membuang air"]'::jsonb, 12),
      (v_set_id, 'Pada kasus nelayan di Bontang yang hilang 10 hari dan meminum air laut, ia justru mengalami dehidrasi berat karena...', 'air laut bersifat hipertonik dan menarik air keluar sel secara osmosis', '["air laut bersifat hipotonik hingga sel membengkak dan lisis", "air laut bersifat isotonik sehingga tidak terserap oleh sel", "garam air laut berperan sebagai pelarut yang mengencerkan darah"]'::jsonb, 13),
      (v_set_id, 'Saat seseorang meminum air laut, kadar garam darah meningkat menjadi lebih pekat dari cairan sel. Dampak pada sel-sel tubuh adalah...', 'air sel tertarik keluar secara osmosis hingga sel mengerut (krenasi)', '["air masuk deras ke dalam sel hingga sel pecah (lisis)", "sel mengalami plasmolisis karena dinding selnya terlepas", "glukosa dalam darah keluar meninggalkan sel lewat protein transpor"]'::jsonb, 14),
      (v_set_id, 'Pada kasus banjir rob yang merendam 55 hektare sawah di Bantul, tanaman sayur tampak layu dan gagal panen meski terendam air karena...', 'air rob hipertonik sehingga air akar keluar dan sel mengalami plasmolisis', '["air rob hipotonik sehingga sel akar menyerap air berlebih hingga lisis", "air rob isotonik sehingga akar tidak dapat melakukan difusi oksigen", "dinding sel akar larut oleh air pasang sehingga tanaman layu"]'::jsonb, 15);
    END IF;
  END IF;
END $$;
