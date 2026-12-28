import { GameMode, LanguageCode } from '../types/racing';

export interface Translations {
  tracksTab: string;
  garageTab: string;
  day: string;
  night: string;
  startRace: string;
  launchArena: string;
  startNitroAd: string;
  nitroBoosted: string;
  dailyCrate: string;
  dailyClaimed: string;
  modeRace: string;
  modeTimeTrial: string;
  modeDrift: string;
  modeAdventure: string;
  modeTrick: string;
  modeTraffic: string;
  modeFreeDrive: string;
  missionLabel: string;
  missionsDone: string;
  bankAndExit: string;
  repairTitle: string;
  repairBtn: string;
  skipBtn: string;
  doubleCreditsAd: string;
  doubleClaimed: string;
  trialAd: string;
  playAgain: string;
  nextTrack: string;
  tracksAndGarage: string;
  resume: string;
  restart: string;
  paused: string;
  credits: string;
  totalScore: string;
  bestCombo: string;
  airStunts: string;
  nearMisses: string;
  leaderboardUpdated: string;
  equipped: string;
  owned: string;
}

export const LANGUAGE_LABELS: Array<{ code: LanguageCode; flag: string; label: string }> = [
  { code: 'en', flag: 'EN', label: 'English' },
  { code: 'es', flag: 'ES', label: 'Español' },
  { code: 'pt', flag: 'PT', label: 'Português' },
  { code: 'ru', flag: 'RU', label: 'Русский' },
  { code: 'tr', flag: 'TR', label: 'Türkçe' },
  { code: 'de', flag: 'DE', label: 'Deutsch' },
  { code: 'id', flag: 'ID', label: 'Indonesia' },
];

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    tracksTab: 'Tracks & Modes',
    garageTab: 'Garage',
    day: 'DAY',
    night: 'NIGHT',
    startRace: 'Start',
    launchArena: 'Launch Arena',
    startNitroAd: 'Watch Ad — Start 100% Nitro',
    nitroBoosted: '100% Nitro Ready',
    dailyCrate: 'Daily Crate',
    dailyClaimed: 'Claimed',
    modeRace: 'Circuit Race',
    modeTimeTrial: 'Time Trial',
    modeDrift: 'Drift Event',
    modeAdventure: 'Horizon Highway',
    modeTrick: 'Trick',
    modeTraffic: 'Traffic Run',
    modeFreeDrive: 'Free Drive',
    missionLabel: 'Mission',
    missionsDone: 'All Missions Done',
    bankAndExit: 'Bank & Finish',
    repairTitle: 'Vehicle Damaged!',
    repairBtn: 'Repair & Keep Combo [Y]',
    skipBtn: 'Skip',
    doubleCreditsAd: 'Watch Ad — 2× Drift Credits',
    doubleClaimed: '2× Credits Claimed',
    trialAd: 'Try 1 Race',
    playAgain: 'Play Again',
    nextTrack: 'Next Track',
    tracksAndGarage: 'Tracks & Garage',
    resume: 'Resume',
    restart: 'Restart',
    paused: 'Paused',
    credits: 'Credits',
    totalScore: 'Total Score',
    bestCombo: 'Best Combo',
    airStunts: 'Air Stunts',
    nearMisses: 'Near-Miss',
    leaderboardUpdated: 'Leaderboard Updated',
    equipped: 'Equipped',
    owned: 'Owned',
  },
  es: {
    tracksTab: 'Pistas y Modos',
    garageTab: 'Garaje',
    day: 'DÍA',
    night: 'NOCHE',
    startRace: 'Iniciar',
    launchArena: 'Lanzar Arena',
    startNitroAd: 'Ver anuncio — 100% Nitro',
    nitroBoosted: '100% Nitro Listo',
    dailyCrate: 'Caja Diaria',
    dailyClaimed: 'Reclamado',
    modeRace: 'Carrera',
    modeTimeTrial: 'Contrarreloj',
    modeDrift: 'Evento Drift',
    modeAdventure: 'Autopista Horizon',
    modeTrick: 'Trucos',
    modeTraffic: 'Tráfico',
    modeFreeDrive: 'Libre',
    missionLabel: 'Misión',
    missionsDone: 'Misiones Completas',
    bankAndExit: 'Cobrar y Salir',
    repairTitle: '¡Auto Dañado!',
    repairBtn: 'Reparar y Seguir Combo [Y]',
    skipBtn: 'Omitir',
    doubleCreditsAd: 'Ver anuncio — 2× Créditos',
    doubleClaimed: '2× Créditos Listos',
    trialAd: 'Probar 1',
    playAgain: 'Jugar de nuevo',
    nextTrack: 'Siguiente pista',
    tracksAndGarage: 'Pistas y Garaje',
    resume: 'Reanudar',
    restart: 'Reiniciar',
    paused: 'Pausa',
    credits: 'Créditos',
    totalScore: 'Puntos',
    bestCombo: 'Mejor Combo',
    airStunts: 'Saltos',
    nearMisses: 'Roce',
    leaderboardUpdated: 'Récord Subido',
    equipped: 'Equipado',
    owned: 'Tuyo',
  },
  pt: {
    tracksTab: 'Pistas e Modos',
    garageTab: 'Garagem',
    day: 'DIA',
    night: 'NOITE',
    startRace: 'Iniciar',
    launchArena: 'Entrar Arena',
    startNitroAd: 'Ver anúncio — 100% Nitro',
    nitroBoosted: '100% Nitro Pronto',
    dailyCrate: 'Caixa Diária',
    dailyClaimed: 'Coletado',
    modeRace: 'Corrida',
    modeTimeTrial: 'Tempo',
    modeDrift: 'Evento Drift',
    modeAdventure: 'Rodovia Horizon',
    modeTrick: 'Manobras',
    modeTraffic: 'Trânsito',
    modeFreeDrive: 'Livre',
    missionLabel: 'Missão',
    missionsDone: 'Missões Completas',
    bankAndExit: 'Salvar e Sair',
    repairTitle: 'Carro Danificado!',
    repairBtn: 'Reparar e Manter Combo [Y]',
    skipBtn: 'Pular',
    doubleCreditsAd: 'Ver anúncio — 2× Créditos',
    doubleClaimed: '2× Créditos Recebidos',
    trialAd: 'Testar 1',
    playAgain: 'Jogar novamente',
    nextTrack: 'Próxima pista',
    tracksAndGarage: 'Pistas e Garagem',
    resume: 'Continuar',
    restart: 'Reiniciar',
    paused: 'Pausado',
    credits: 'Créditos',
    totalScore: 'Pontuação',
    bestCombo: 'Melhor Combo',
    airStunts: 'Aéreo',
    nearMisses: 'Fininha',
    leaderboardUpdated: 'Ranking Atualizado',
    equipped: 'Equipado',
    owned: 'Adquirido',
  },
  ru: {
    tracksTab: 'Трассы и Режимы',
    garageTab: 'Гараж',
    day: 'ДЕНЬ',
    night: 'НОЧЬ',
    startRace: 'Старт',
    launchArena: 'На арену',
    startNitroAd: 'Реклама — 100% Нитро',
    nitroBoosted: 'Нитро 100%',
    dailyCrate: 'Бонус дня',
    dailyClaimed: 'Получено',
    modeRace: 'Гонка',
    modeTimeTrial: 'Время',
    modeDrift: 'Дрифт',
    modeAdventure: 'Шоссе Horizon',
    modeTrick: 'Трюки',
    modeTraffic: 'Трафик',
    modeFreeDrive: 'Свободно',
    missionLabel: 'Миссия',
    missionsDone: 'Все выполнены',
    bankAndExit: 'Забрать и выйти',
    repairTitle: 'Машина повреждена!',
    repairBtn: 'Починить и сохранить комбо [Y]',
    skipBtn: 'Пропуск',
    doubleCreditsAd: 'Реклама — 2× Кредиты',
    doubleClaimed: '2× Получено',
    trialAd: 'Тест 1',
    playAgain: 'Ещё раз',
    nextTrack: 'Следующая',
    tracksAndGarage: 'Трассы и Гараж',
    resume: 'Продолжить',
    restart: 'Заново',
    paused: 'Пауза',
    credits: 'Кредиты',
    totalScore: 'Счёт',
    bestCombo: 'Комбо',
    airStunts: 'Прыжки',
    nearMisses: 'Опасный',
    leaderboardUpdated: 'Рекорд отправлен',
    equipped: 'Выбрано',
    owned: 'Куплено',
  },
  tr: {
    tracksTab: 'Pistler ve Modlar',
    garageTab: 'Garaj',
    day: 'GÜNDÜZ',
    night: 'GECE',
    startRace: 'Başla',
    launchArena: 'Arenaya Gir',
    startNitroAd: 'Reklam — %100 Nitro',
    nitroBoosted: '%100 Nitro Hazır',
    dailyCrate: 'Günlük Kutu',
    dailyClaimed: 'Alındı',
    modeRace: 'Yarış',
    modeTimeTrial: 'Zaman',
    modeDrift: 'Drift',
    modeAdventure: 'Horizon Yolu',
    modeTrick: 'Akrobasi',
    modeTraffic: 'Trafik',
    modeFreeDrive: 'Serbest',
    missionLabel: 'Görev',
    missionsDone: 'Görevler Tamam',
    bankAndExit: 'Puanı Al',
    repairTitle: 'Araç Hasarlı!',
    repairBtn: 'Onar ve Komboyu Koru [Y]',
    skipBtn: 'Geç',
    doubleCreditsAd: 'Reklam — 2× Kredi',
    doubleClaimed: '2× Kredi Alındı',
    trialAd: '1 Yarış Dene',
    playAgain: 'Tekrar Oyna',
    nextTrack: 'Sonraki Pist',
    tracksAndGarage: 'Pistler ve Garaj',
    resume: 'Devam',
    restart: 'Yeniden',
    paused: 'Duraklatıldı',
    credits: 'Kredi',
    totalScore: 'Toplam Skor',
    bestCombo: 'En İyi Kombo',
    airStunts: 'Hava',
    nearMisses: 'Teğet',
    leaderboardUpdated: 'Sıralama Güncellendi',
    equipped: 'Takılı',
    owned: 'Sahip',
  },
  de: {
    tracksTab: 'Strecken & Modi',
    garageTab: 'Garage',
    day: 'TAG',
    night: 'NACHT',
    startRace: 'Start',
    launchArena: 'Arena starten',
    startNitroAd: 'Werbung — 100% Nitro',
    nitroBoosted: '100% Nitro Bereit',
    dailyCrate: 'Tageskiste',
    dailyClaimed: 'Abgeholt',
    modeRace: 'Rennen',
    modeTimeTrial: 'Zeitfahren',
    modeDrift: 'Drift-Event',
    modeAdventure: 'Horizon Highway',
    modeTrick: 'Tricks',
    modeTraffic: 'Verkehr',
    modeFreeDrive: 'Freie Fahrt',
    missionLabel: 'Mission',
    missionsDone: 'Alle fertig',
    bankAndExit: 'Sichern & Ende',
    repairTitle: 'Schaden!',
    repairBtn: 'Reparieren & Combo halten [Y]',
    skipBtn: 'Überspringen',
    doubleCreditsAd: 'Werbung — 2× Credits',
    doubleClaimed: '2× Erhalten',
    trialAd: '1× Testen',
    playAgain: 'Nochmal',
    nextTrack: 'Nächste Strecke',
    tracksAndGarage: 'Strecken & Garage',
    resume: 'Weiter',
    restart: 'Neustart',
    paused: 'Pause',
    credits: 'Credits',
    totalScore: 'Punkte',
    bestCombo: 'Beste Combo',
    airStunts: 'Sprünge',
    nearMisses: 'Knapp',
    leaderboardUpdated: 'Rangliste aktualisiert',
    equipped: 'Aktiv',
    owned: 'Besitz',
  },
  id: {
    tracksTab: 'Trek & Mode',
    garageTab: 'Garasi',
    day: 'SIANG',
    night: 'MALAM',
    startRace: 'Mulai',
    launchArena: 'Masuk Arena',
    startNitroAd: 'Iklan — 100% Nitro',
    nitroBoosted: '100% Nitro Siap',
    dailyCrate: 'Peti Harian',
    dailyClaimed: 'Diklaim',
    modeRace: 'Balapan',
    modeTimeTrial: 'Waktu',
    modeDrift: 'Event Drift',
    modeAdventure: 'Horizon Highway',
    modeTrick: 'Trik',
    modeTraffic: 'Lalu Lintas',
    modeFreeDrive: 'Bebas',
    missionLabel: 'Misi',
    missionsDone: 'Semua Selesai',
    bankAndExit: 'Simpan Skor',
    repairTitle: 'Mobil Rusak!',
    repairBtn: 'Perbaiki & Jaga Kombo [Y]',
    skipBtn: 'Lewati',
    doubleCreditsAd: 'Iklan — 2× Kredit',
    doubleClaimed: '2× Diklaim',
    trialAd: 'Coba 1×',
    playAgain: 'Main Lagi',
    nextTrack: 'Trek Berikutnya',
    tracksAndGarage: 'Trek & Garasi',
    resume: 'Lanjut',
    restart: 'Ulang',
    paused: 'Jeda',
    credits: 'Kredit',
    totalScore: 'Total Skor',
    bestCombo: 'Kombo Terbaik',
    airStunts: 'Udara',
    nearMisses: 'Nyaris',
    leaderboardUpdated: 'Papan Skor Diperbarui',
    equipped: 'Dipakai',
    owned: 'Dimiliki',
  },
};

export function detectInitialLanguage(bridgeLang?: string): LanguageCode {
  const raw = (bridgeLang || (typeof navigator !== 'undefined' ? navigator.language : 'en'))
    .toLowerCase()
    .slice(0, 2);
  if (raw === 'es' || raw === 'pt' || raw === 'ru' || raw === 'tr' || raw === 'de' || raw === 'id') {
    return raw;
  }
  return 'en';
}

export function getModeLabel(mode: GameMode, t: Translations): string {
  switch (mode) {
    case 'race':
      return t.modeRace;
    case 'time_trial':
      return t.modeTimeTrial;
    case 'drift':
      return t.modeDrift;
    case 'adventure':
      return t.modeAdventure;
    case 'trick':
      return t.modeTrick;
    case 'traffic':
      return t.modeTraffic;
    case 'free_drive':
      return t.modeFreeDrive;
  }
}
