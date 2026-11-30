import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1577012121089212438',
})

const ASSETS = 'https://broodmother.ru/img/premid/'
const asset = (name: string) => `${ASSETS}${name}.png`
const browsingSince = Math.floor(Date.now() / 1000)

function shown(selector: string) {
  const element = document.querySelector<HTMLElement>(selector)
  return !!element && !element.hidden
}

function gameLine(game: DOMStringMap) {
  const stars = Number(game.stars) || 0
  const loot = `${game.gold || 0} золота`
  const wanted = stars ? `Розыск ${'★'.repeat(stars)} · ${loot}` : loot
  if (game.state === 'title')
    return { details: 'В главном меню', state: 'Собирается в Добрянку' }
  if (game.death)
    return { details: game.death, state: 'ПОТРАЧЕНО' }
  if (game.state === 'win')
    return { details: 'Прошёл Добрянку', state: loot }
  if (game.zone === 'race')
    return { details: game.place || 'Гонка', state: `Место ${game.rank}` }
  if (game.place)
    return { details: game.place, state: wanted }
  if (game.ride)
    return { details: `Катает ${game.ride}`, state: wanted }
  return { details: game.gun ? `Пешком, в руках ${game.gun}` : 'Шатается по Добрянке пешком', state: wanted }
}

function gameBadge(game: DOMStringMap) {
  const stars = Number(game.stars) || 0
  if (game.death)
    return { smallImageKey: asset('skull'), smallImageText: game.death }
  if (stars)
    return { smallImageKey: asset('star'), smallImageText: `Розыск: ${stars}` }
  if (game.zone === 'race')
    return { smallImageKey: asset('race'), smallImageText: game.place }
  return { smallImageKey: asset(game.weather || 'sun'), smallImageText: game.sky }
}

function gameActivity(game: DOMStringMap): PresenceData {
  return {
    name: 'GTA VI',
    type: ActivityType.Playing,
    largeImageKey: asset('logo'),
    ...gameLine(game),
    ...gameBadge(game),
    startTimestamp: Number(game.since) || browsingSince,
    buttons: [{ label: 'Играть в GTA VI', url: `${location.origin}/` }],
  }
}

function siteLine() {
  if (shown('#heroesView')) {
    const hero = document.querySelector('.hero-panel.active [data-hero-name]')?.textContent?.trim()
    return { details: 'Смотрит героев', state: hero || 'Патч 7.42' }
  }
  if (shown('#photosView'))
    return { details: 'Листает фото', state: 'Галерея админов' }
  return { details: 'На главной', state: 'Читает слив патча' }
}

function siteActivity(): PresenceData {
  return {
    name: 'broodmother',
    type: ActivityType.Watching,
    largeImageKey: `${ASSETS}site.jpg`,
    ...siteLine(),
    startTimestamp: browsingSince,
    buttons: [{ label: 'Открыть broodmother', url: `${location.origin}/` }],
  }
}

presence.on('UpdateData', () => {
  const game = document.querySelector<HTMLDialogElement>('dialog#gta')
  presence.setActivity(game?.open ? gameActivity(game.dataset) : siteActivity())
})
