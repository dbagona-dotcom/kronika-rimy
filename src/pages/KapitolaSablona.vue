<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <q-page class="page">
    <!-- SCROLL PROGRESS BAR -->
    <div class="progress-bar" :style="{ width: scrollProgress + '%' }"></div>

    <div v-if="kapitola">
      <!-- HERO OBRÁZEK -->
      <div v-if="kapitola.images?.hero" class="hero">
        <div class="hero-placeholder" :class="{ 'hero-placeholder--hidden': imgLoaded }"></div>

        <img
          :src="'/' + kapitola.images.hero"
          :alt="kapitola.title"
          class="hero-img"
          :class="{ 'hero-img--loaded': imgLoaded }"
          @load="imgLoaded = true"
        />
        <div class="hero-content">
          <div class="hero-meta">{{ kapitola.years }}</div>
          <h1 class="hero-title">{{ kapitola.title }}</h1>
          <div class="hero-divider">
            <div class="hero-divider-line"></div>
            <div class="hero-divider-gem"></div>
            <div class="hero-divider-line"></div>
          </div>
        </div>
      </div>

      <div class="kapitola-wrap">
        <!-- ZPĚT -->
        <router-link to="/" class="back-btn">← Zpět na rozcestník</router-link>

        <!-- HEADER — jen pokud není hero obrázek -->
        <div v-if="!kapitola.images?.hero" class="kap-header">
          <div class="kap-meta">{{ kapitola.years }}</div>
          <h1 class="kap-title">{{ kapitola.title }}</h1>
          <div class="kap-divider">
            <div class="kap-divider-line"></div>
            <div class="kap-divider-ornament"></div>
            <div class="kap-divider-line"></div>
          </div>
        </div>

        <!-- SEKCE -->
        <div class="kap-body">
          <div class="sekce">
            <div class="sekce-header">
              <span class="sekce-num">I.</span>
              <h2 class="sekce-title">Historický kontext</h2>
            </div>
            <div class="sekce-content">
              <p v-for="(odstavec, i) in kapitola.sections.kontext" :key="i" class="sekce-text">
                {{ odstavec }}
              </p>
            </div>
          </div>

          <div class="sekce">
            <div class="sekce-header">
              <span class="sekce-num">II.</span>
              <h2 class="sekce-title">Armáda a vojenství</h2>
            </div>
            <div class="sekce-content">
              <p v-for="(odstavec, i) in kapitola.sections.armada" :key="i" class="sekce-text">
                {{ odstavec }}
              </p>
            </div>
          </div>

          <div class="sekce sekce-konflikt">
            <div v-if="mapa && siroke" class="mapa-vedle">
              <MapaTazeni
                :key="kapitola.id"
                :mapa="mapa"
                :krok="krokCteni"
                class="mapa-vedle-okno"
              />
            </div>

            <div class="sekce-header">
              <span class="sekce-num">III.</span>
              <h2 class="sekce-title">Konflikt a jeho průběh</h2>
            </div>
            <MapaTazeni
              v-if="mapa && !siroke"
              :key="kapitola.id"
              :mapa="mapa"
              :krok="krokRucne"
              ovladani
              class="mapa-v-textu"
              @krok="krokRucne = $event"
            />

            <div class="sekce-content" ref="konfliktRef">
              <template v-for="(odstavec, i) in kapitola.sections.konflikt" :key="i">
                <div v-if="letopocet(odstavec)" class="letopocet">
                  <span class="letopocet-rok">{{ letopocet(odstavec).rok }}</span>
                  <span class="letopocet-misto">{{ letopocet(odstavec).misto }}</span>
                </div>
                <p class="sekce-text">{{ odstavec }}</p>
              </template>

              <!-- MAPA -->
              <div v-if="kapitola.images?.mapa" class="inline-img-wrap">
                <img
                  :src="'/' + kapitola.images.mapa.src"
                  :alt="kapitola.images.mapa.caption"
                  class="inline-img"
                />
                <div class="inline-img-caption">{{ kapitola.images.mapa.caption }}</div>
              </div>
            </div>
          </div>

          <div class="sekce sekce-pribeh">
            <div class="sekce-header">
              <span class="sekce-num">IV.</span>
              <h2 class="sekce-title">Osobní příběh</h2>
            </div>
            <div class="sekce-content pribeh-content">
              <p
                v-for="(odstavec, i) in kapitola.sections.pribeh"
                :key="i"
                class="sekce-text pribeh-text"
              >
                {{ odstavec }}
              </p>
            </div>
          </div>
        </div>

        <!-- POZVÁNKA DO DALŠÍ KAPITOLY -->
        <router-link v-if="nasledujici" :to="'/kapitola/' + dalsi" class="nasleduje">
          <img
            :src="'/' + nasledujici.obraz"
            alt=""
            loading="lazy"
            :style="{ '--pomer': pomerObrazu }"
            @load="pomerObrazu = $event.target.naturalWidth / $event.target.naturalHeight"
          />
          <span class="nasleduje-label">Následuje</span>
          <strong>{{ nasledujici.nazev }}</strong>
          <em>{{ nasledujici.roky }}</em>
        </router-link>

        <!-- NAVIGACE -->
        <div class="kap-nav">
          <button class="nav-btn" :disabled="!predchozi" @click="prejdi(predchozi)">
            ← Předchozí
          </button>
          <button class="nav-btn nav-btn-primary" @click="markRead">
            {{ precteno ? '✓ Přečteno' : 'Označit jako přečtené' }}
          </button>
          <button class="nav-btn" :disabled="!dalsi" @click="prejdi(dalsi)">Další →</button>
        </div>

        <!-- NÁHODNÁ KAPITOLA -->
        <div class="nahodna-wrap">
          <span class="nahodna-label">Chcete vyzkoušet náhodnou kapitolu?</span>
          <button class="nav-btn nav-btn-gold" @click="nahodnaKapitola">↯ Náhodná kapitola</button>
        </div>
      </div>
    </div>

    <div v-else class="not-found">
      <p>Kapitola nenalezena.</p>
      <router-link to="/">← Zpět na rozcestník</router-link>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMeta } from 'quasar'
import { useProgress } from 'src/composables/useProgress'

const MapaTazeni = defineAsyncComponent(() => import('components/MapaTazeni.vue'))

const route = useRoute()
const router = useRouter()
const { markRead: ulozPrecteno, isRead } = useProgress()

const kapitola = ref(null)
const scrollProgress = ref(0)
const imgLoaded = ref(false)

useMeta(() => ({
  title: kapitola.value ? `${kapitola.value.title} | Kronika Říma` : 'Kronika Říma',
}))

function updateScroll() {
  const scrollTop = window.scrollY
  const docHeight = document.documentElement.scrollHeight - window.innerHeight
  scrollProgress.value = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0
  if (mapa.value && siroke.value) zmerCteni()
}

// ── MAPA TAŽENÍ ──
// Široká obrazovka: mapa stojí vedle textu a posouvá se čtením. Jinak se listuje šipkami.
const mapyKapitol = import.meta.glob('../mapy/kapitoly/*.json')
const mapa = ref(null)
const konfliktRef = ref(null)
const krokCteni = ref(-1)
const krokRucne = ref(-1)
const dotazSirka = window.matchMedia('(min-width: 1500px)')
const siroke = ref(dotazSirka.matches)
const zmenaSirky = (e) => {
  siroke.value = e.matches
  updateScroll()
}

async function nactiMapu(id) {
  const nacti = mapyKapitol[`../mapy/kapitoly/${id}.json`]
  return nacti ? (await nacti()).default : null
}

// Místa v textu, kde se mapa přepíná: začátky vět zapsaných v datech jako "kotva"
let znacky = []
const RADEK = 36 // přibližná výška řádku v px
watch(konfliktRef, najdiZnacky, { flush: 'post' })
function najdiZnacky() {
  if (!konfliktRef.value || !mapa.value) return (znacky = [])
  const texty = [...konfliktRef.value.querySelectorAll('.sekce-text')].map((p) => p.firstChild)
  znacky = mapa.value.kroky.map(({ kotva }) => {
    const uzel = texty.find((t) => t.data.includes(kotva))
    if (!uzel) return console.error('Mapa: v textu chybí věta', kotva)
    const znacka = document.createRange()
    const zacatek = uzel.data.indexOf(kotva)
    znacka.setStart(uzel, zacatek)
    znacka.setEnd(uzel, zacatek + 1)
    return znacka
  })
}

function zmerCteni() {
  const cara = window.innerHeight * 0.4
  krokCteni.value = znacky.findLastIndex((z) => {
    if (!z) return false
    const misto = z.getBoundingClientRect()
    if (misto.top >= cara) return false
    // Věty na stejném řádku se přepínají postupně zleva doprava
    const odstavec = z.startContainer.parentElement.getBoundingClientRect()
    return misto.top + ((misto.left - odstavec.left) / odstavec.width) * RADEK < cara
  })
}

function handleKeydown(e) {
  if (e.key === 'ArrowLeft' && predchozi.value) prejdi(predchozi.value)
  if (e.key === 'ArrowRight' && dalsi.value) prejdi(dalsi.value)
}

onMounted(() => {
  window.addEventListener('scroll', updateScroll)
  window.addEventListener('keydown', handleKeydown)
  dotazSirka.addEventListener('change', zmenaSirky)
  nactiKapitolu(aktualniId.value)
})

onUnmounted(() => {
  window.removeEventListener('scroll', updateScroll)
  window.removeEventListener('keydown', handleKeydown)
  dotazSirka.removeEventListener('change', zmenaSirky)
})

const vsechnyId = [
  '01_1_samnitska_valka',
  '02_latinska_valka',
  '03_2_samnitska_valka',
  '04_3_samnitska_valka',
  '05_pyrrhova_valka',
  '06_1_punska_valka',
  '07_2_punska_valka',
  '08_1_makedonska_valka',
  '09_2_makedonska_valka',
  '10_syrska_valka',
  '11_3_makedonska_valka',
  '12_3_punska_valka',
  '13_numantinska_valka',
  '14_jugurthinska_valka',
  '15_valky_s_kimbry_a_teutony',
  '16_spojenecka_valka',
  '17_sullovy_obcanske_valky',
  '18_sertorijska_valka',
  '19_spartakovo_povstani',
  '20_3_mithridatska_valka',
  '21_caesarovy_galske_valky',
  '22_caesarova_obcanska_valka',
  '23_zaverecne_obcanske_valky',
  '24_bitva_v_teutoburskem_lese',
  '25_dobyti_britanie',
  '26_povstani_boudiky',
  '27_rok_ctyr_cisaru',
  '28_zidovska_valka',
  '29_1_dacka_valka',
  '30_2_dacka_valka',
  '31_parthska_valka_traiana',
  '32_markomanske_valky',
]

const aktualniId = computed(() => route.params.id)
const aktualniIndex = computed(() => vsechnyId.indexOf(aktualniId.value))
const predchozi = computed(() => vsechnyId[aktualniIndex.value - 1] || null)
const dalsi = computed(() => vsechnyId[aktualniIndex.value + 1] || null)
const precteno = computed(() => isRead(aktualniId.value))

function prejdi(id) {
  router.push('/kapitola/' + id)
}

function markRead() {
  ulozPrecteno(aktualniId.value)
}

function nahodnaKapitola() {
  const ostatni = vsechnyId.filter((id) => id !== aktualniId.value)
  const nahodne = ostatni[Math.floor(Math.random() * ostatni.length)]
  prejdi(nahodne)
}

function getSlozka(id) {
  const num = parseInt(id)
  if (num <= 3) return '4_stoleti_pr_n_l'
  if (num <= 7) return '3_stoleti_pr_n_l'
  if (num <= 13) return '2_stoleti_pr_n_l'
  if (num <= 23) return '1_stoleti_pr_n_l'
  if (num <= 28) return '1_stoleti_n_l'
  return '2_stoleti_n_l'
}

async function nactiData(id) {
  const data = await import(`../obsah_strany/${getSlozka(id)}/${id}.json`)
  return data.default
}

async function nactiKapitolu(id) {
  scrollProgress.value = 0
  try {
    const [data, dataMapy] = await Promise.all([nactiData(id), nactiMapu(id)])
    if (id !== aktualniId.value) return
    mapa.value = dataMapy
    kapitola.value = data
    await nextTick()
    najdiZnacky()
  } catch {
    kapitola.value = null
  }
}

// Rok a místo bitvy u odstavce, zapisuje se v JSON kapitoly do "letopocty"
function letopocet(odstavec) {
  return kapitola.value.letopocty?.find((l) => odstavec.startsWith(l.odstavecZacina))
}

// Název a roky další kapitoly pro pozvánku na konci
const nasledujici = ref(null)
const pomerObrazu = ref(1.45) // šířka : výška, upřesní se po načtení
watch(
  dalsi,
  async (id) => {
    nasledujici.value = null
    if (!id) return
    const data = await nactiData(id).catch(() => null)
    if (!data || id !== dalsi.value) return
    nasledujici.value = {
      nazev: data.title.replace(/^Kapitola \d+ — /, '').replace(/ \(.*\)$/, ''),
      roky: data.years,
      obraz: data.images.hero,
    }
  },
  { immediate: true },
)

watch(aktualniId, (id) => {
  scrollProgress.value = 0
  imgLoaded.value = false
  krokCteni.value = -1
  krokRucne.value = -1
  window.scrollTo(0, 0)
  nactiKapitolu(id)
})
</script>

<style scoped>
/* ── PROGRESS BAR ── */
.progress-bar {
  position: fixed;
  top: 64px;
  left: 0;
  height: 2px;
  background: #9b1b1b;
  z-index: 1000;
  transition: width 0.1s linear;
  pointer-events: none;
}

.page {
  background: var(--bg-primary);
  min-height: 100vh;
  overflow-x: clip;
}

/* ═══════════════════════════════════════
   HERO
═══════════════════════════════════════ */
.hero {
  position: relative;
  width: 100%;
  height: 80vh;
  min-height: 460px;
  overflow: hidden;
  background: #0d0a07;
}

.hero-placeholder {
  position: absolute;
  inset: 0;
  background: #0d0a07;
  z-index: 1;
  transition: opacity 0.6s ease;
}

.hero-placeholder--hidden {
  opacity: 0;
  pointer-events: none;
}

.hero-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 35%;
  filter: brightness(0.4) saturate(0.8);
  transform: scale(1.04);
  opacity: 0;
  transition: opacity 0.6s ease;
  z-index: 1;
}

.hero-img--loaded {
  opacity: 1;
  animation: heroZoom 12s ease-out forwards;
}

@keyframes heroZoom {
  from {
    transform: scale(1.04);
  }
  to {
    transform: scale(1);
  }
}

/* Gradient overlay dole */
.hero::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 55%;
  background: linear-gradient(to bottom, transparent, var(--bg-primary));
  pointer-events: none;
  z-index: 2;
}

/* Text přes hero */
.hero-content {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 3rem 4rem 2.5rem;
  text-align: center;
  z-index: 3;
}

.hero-meta {
  font-family: 'Cinzel', serif;
  font-size: 0.65rem;
  letter-spacing: 0.35em;
  text-transform: uppercase;
  color: rgba(201, 168, 76, 0.7);
  margin-bottom: 0.75rem;
}

.hero-title {
  font-family: 'Cinzel', serif;
  font-size: clamp(1.5rem, 4vw, 2.6rem);
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.25;
  margin-bottom: 1.25rem;
  text-shadow: 0 2px 20px rgba(0, 0, 0, 0.8);
}

.hero-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}

.hero-divider-line {
  width: 80px;
  height: 1px;
  background: rgba(201, 168, 76, 0.5);
}
.hero-divider-gem {
  width: 6px;
  height: 6px;
  background: #9b1b1b;
  transform: rotate(45deg);
}

/* ═══════════════════════════════════════
   TĚLO KAPITOLY
═══════════════════════════════════════ */
.kapitola-wrap {
  max-width: 780px;
  margin: 0 auto;
  padding: 3rem 4rem 8rem;
}

/* Tlačítko zpět */
.back-btn {
  display: inline-block;
  font-family: 'Cinzel', serif;
  font-size: 0.65rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--text-subtle);
  text-decoration: none;
  margin-bottom: 3rem;
  transition: color 0.2s;
}
.back-btn:hover {
  color: var(--text-gold);
}

/* ═══════════════════════════════════════
   HEADER (pouze kapitoly bez hero obrázku)
═══════════════════════════════════════ */
.kap-header {
  text-align: center;
  margin-bottom: 4rem;
}

.kap-meta {
  font-family: 'Cinzel', serif;
  font-size: 0.65rem;
  letter-spacing: 0.35em;
  text-transform: uppercase;
  color: var(--text-red);
  margin-bottom: 1rem;
}

.kap-title {
  font-family: 'Cinzel', serif;
  font-size: clamp(1.8rem, 4vw, 2.8rem);
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
  margin-bottom: 1.5rem;
}

.kap-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}
.kap-divider-line {
  width: 60px;
  height: 1px;
  background: var(--border-gold);
}
.kap-divider-ornament {
  width: 6px;
  height: 6px;
  background: #9b1b1b;
  transform: rotate(45deg);
}

/* ═══════════════════════════════════════
   SEKCE
═══════════════════════════════════════ */
.kap-body {
  display: flex;
  flex-direction: column;
  gap: 4rem;
}

.sekce-header {
  display: flex;
  align-items: baseline;
  gap: 1rem;
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-gold);
}

.sekce-num {
  font-family: 'Cinzel', serif;
  font-size: 0.68rem;
  letter-spacing: 0.25em;
  color: var(--text-red);
  flex-shrink: 0;
}

.sekce-title {
  font-family: 'Cinzel', serif;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: 0.05em;
}

.sekce-content {
  padding-left: 1rem;
  border-left: 1px solid var(--border-red);
}

.sekce-text {
  font-family: 'EB Garamond', serif;
  font-size: 1.18rem;
  color: var(--text-body);
  line-height: 2;
  margin-bottom: 1.25rem;
}
.sekce-text:last-child {
  margin-bottom: 0;
}

/* Letopočet — mobil a tablet nad odstavcem, počítač na okraji */
.letopocet {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  margin: 2.25rem 0 0.5rem;
  font-family: 'Cinzel', serif;
}
.letopocet-rok {
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1;
  color: var(--text-gold);
}
.letopocet-misto {
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  color: var(--text-muted);
}

@media (min-width: 1025px) {
  .sekce-content {
    position: relative;
  }
  .letopocet {
    position: absolute;
    right: calc(100% + 1.75rem);
    flex-direction: column;
    align-items: flex-end;
    gap: 0.45rem;
    max-width: 8rem;
    margin: 0.5rem 0 0;
    text-align: right;
  }
}

/* ═══════════════════════════════════════
   INLINE MAPA (obrázek v sekci III)
═══════════════════════════════════════ */
.inline-img-wrap {
  margin: 2rem 0 1rem;
}

.inline-img {
  width: 100%;
  max-height: 460px;
  object-fit: contain;
  filter: sepia(0.15) brightness(0.9);
  border: 1px solid var(--border-gold);
  transition: filter 0.3s;
}

.inline-img:hover {
  filter: sepia(0) brightness(1);
}

.inline-img-caption {
  font-family: 'EB Garamond', serif;
  font-size: 0.88rem;
  font-style: italic;
  color: var(--text-subtle);
  text-align: center;
  margin-top: 0.5rem;
}

/* ═══════════════════════════════════════
   OSOBNÍ PŘÍBĚH (sekce IV)
═══════════════════════════════════════ */
.sekce-pribeh {
  background: var(--pribeh-bg);
  border: 1px solid var(--pribeh-border);
  border-left: 3px solid var(--pribeh-line);
  padding: 2rem 2.5rem;
}

.sekce-pribeh .sekce-content {
  padding-left: 0;
  border-left: none;
}

.pribeh-text {
  font-style: italic;
  color: var(--text-pribeh);
}

/* ═══════════════════════════════════════
   MAPA TAŽENÍ
═══════════════════════════════════════ */
.sekce-konflikt {
  position: relative;
}
.mapa-v-textu {
  margin-bottom: 2.5rem;
}
.mapa-vedle {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(100% + 3.5rem);
  width: min(440px, 50vw - 326px - 6rem);
}
.mapa-vedle-okno {
  position: sticky;
  top: 104px;
}

/* ═══════════════════════════════════════
   POZVÁNKA DO DALŠÍ KAPITOLY
═══════════════════════════════════════ */
.nasleduje {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.8rem;
  min-height: 70vh;
  margin: 6rem calc(50% - 50vw) 0;
  padding: 3rem 1.25rem;
  overflow: hidden;
  text-align: center;
  text-decoration: none;
  text-shadow: 0 2px 18px #000;
  background: #080808;
}
.nasleduje img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 25%;
  filter: brightness(0.38);
  transition: filter 0.8s;
}
.nasleduje:hover img {
  filter: brightness(0.6);
}
.nasleduje > :not(img) {
  position: relative;
}
.nasleduje-label {
  font-family: 'EB Garamond', serif;
  font-style: italic;
  font-size: 1.25rem;
  color: #ede8dc;
}
.nasleduje strong {
  font-family: 'Cinzel', serif;
  font-size: clamp(1.9rem, 5vw, 3.6rem);
  line-height: 1.15;
  color: #ede8dc;
}
.nasleduje em {
  font-family: 'Cinzel', serif;
  font-style: normal;
  color: #e0c06a;
}
.nasleduje + .kap-nav {
  margin-top: 0;
  border-top: 0;
}

/* Počítač: celý obraz bez ořezu a text vedle něj */
@media (min-width: 1025px) {
  .nasleduje {
    display: grid;
    grid-template-columns: auto auto;
    grid-template-rows: 1fr auto auto auto 1fr;
    justify-content: center;
    gap: 0.8rem 4rem;
    min-height: 0;
    margin-top: 4rem;
    padding: 2rem 1.25rem 3rem;
    text-align: left;
    text-shadow: none;
    background: none;
  }
  .nasleduje img {
    position: static;
    grid-area: 1 / 1 / 6 / 2;
    width: auto;
    height: min(56vh, 50vw / var(--pomer));
    aspect-ratio: var(--pomer);
    border: 1px solid var(--border-gold-hover);
    filter: brightness(0.85);
  }
  .nasleduje:hover img {
    filter: none;
  }
  .nasleduje-label {
    grid-area: 2 / 2;
    color: var(--text-primary);
  }
  .nasleduje strong {
    grid-area: 3 / 2;
    max-width: 9em;
    font-size: clamp(2rem, 2.7vw, 3.2rem);
    color: var(--text-primary);
  }
  .nasleduje em {
    grid-area: 4 / 2;
    color: var(--text-gold);
  }
}

/* ═══════════════════════════════════════
   NAVIGACE
═══════════════════════════════════════ */
.kap-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 5rem;
  padding-top: 2rem;
  border-top: 1px solid var(--border-gold);
  gap: 1rem;
}

.nav-btn {
  font-family: 'Cinzel', serif;
  font-size: 0.72rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--text-muted);
  background: none;
  border: 1px solid var(--border-gold);
  padding: 0.7rem 1.4rem;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.nav-btn:hover:not(:disabled) {
  color: var(--text-gold);
  border-color: var(--border-gold-hover);
}
.nav-btn:disabled {
  opacity: 0.25;
  cursor: default;
}
.nav-btn-primary {
  color: var(--text-red);
  border-color: var(--border-red);
}
.nav-btn-primary:hover {
  color: #e84040 !important;
  border-color: rgba(194, 43, 43, 0.6) !important;
}
.nav-btn-gold {
  color: var(--text-gold);
  border-color: var(--border-gold);
}
.nav-btn-gold:hover {
  color: var(--text-gold-hover) !important;
  border-color: var(--border-gold-hover) !important;
}

.nahodna-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border-gold);
}

.nahodna-label {
  font-family: 'EB Garamond', serif;
  font-style: italic;
  font-size: 1rem;
  color: var(--text-subtle);
}

/* ═══════════════════════════════════════
   404
═══════════════════════════════════════ */
.not-found {
  text-align: center;
  padding: 8rem 2rem;
  font-family: 'Cinzel', serif;
  color: var(--text-subtle);
}
.not-found a {
  color: var(--text-red);
  text-decoration: none;
}

/* ═══════════════════════════════════════
   RESPONZIVITA
═══════════════════════════════════════ */
/* Počítač: celý obraz v rámu, nadpis pod ním */
@media (min-width: 1025px) {
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    height: auto;
    padding-top: 28px;
    background: none;
  }
  .hero-placeholder,
  .hero::after {
    display: none;
  }
  .hero-img {
    position: static;
    width: auto;
    /* výška podle okna; druhá hodnota hlídá, aby se nejširší obraz (2 : 1) vešel do šířky */
    height: max(320px, min(100vh - 292px, 44vw));
    border: 1px solid rgba(201, 168, 76, 0.45);
    outline: 1px solid rgba(201, 168, 76, 0.15);
    outline-offset: 7px;
    filter: brightness(0.85);
    transform: none;
    animation: none;
  }
  .hero-content {
    position: static;
    padding: 30px 4rem 0;
  }
  .hero-meta {
    font-size: 0.8rem;
    letter-spacing: 0.3em;
    color: var(--text-gold);
  }
  .hero-title {
    text-shadow: none;
  }
}

@media (min-width: 769px) and (max-width: 1024px) {
  .hero {
    height: 60vh;
  }
  .hero::after {
    height: 45%;
  }
  .hero-content {
    padding: 2rem 3rem 1.75rem;
  }
  .kapitola-wrap {
    padding: 2rem 3rem 6rem;
    max-width: 680px;
  }
  .sekce-pribeh {
    padding: 2rem 1.5rem;
  }
  .kap-nav {
    gap: 0.75rem;
  }
  .nav-btn {
    padding: 0.6rem 1rem;
  }
}

@media (max-width: 768px) {
  .progress-bar {
    top: 0;
  }

  .hero {
    height: 45vh;
    min-height: 280px;
  }

  .hero::after {
    height: 40%;
  }

  .hero-content {
    padding: 1.5rem 1.25rem 1.25rem;
  }

  .hero-title {
    font-size: clamp(1.3rem, 5vw, 1.9rem);
    margin-bottom: 0.75rem;
  }

  .hero-meta {
    margin-bottom: 0.5rem;
  }

  .kapitola-wrap {
    padding: 1.5rem 1.25rem 4rem;
  }

  .back-btn {
    margin-bottom: 1.5rem;
  }

  .kap-title {
    font-size: 1.6rem;
  }
  .sekce-content {
    padding-left: 0.75rem;
  }
  .sekce-pribeh {
    padding: 1.5rem 1rem;
  }
  .kap-nav {
    flex-direction: column;
    gap: 0.75rem;
  }
  .nav-btn {
    width: 100%;
    text-align: center;
  }
  .nahodna-wrap {
    flex-direction: column;
    gap: 0.75rem;
    text-align: center;
  }
}
</style>
