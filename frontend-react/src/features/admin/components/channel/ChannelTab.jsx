// «Telegram»: the post factory of the agency's channel: rules (when and what), today's slots,
// what goes next and what already went out. Posts objects and articles; some articles as Telegraph pages.
import { useCallback, useEffect, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import ChannelToday from './ChannelToday.jsx'
import ChannelRules from './ChannelRules.jsx'
import ChannelQueue from './ChannelQueue.jsx'
import ChannelHistory from './ChannelHistory.jsx'
import ChannelBot from './ChannelBot.jsx'
import './channel.css'

function ConnectSteps() {
  return (
    <div className="ch-connect" role="note">
      <h3>Канал ще не підключено</h3>
      <ol>
        <li>Створіть новий канал у Telegram і дайте йому коротку адресу, напр. @dominium_zakarpattia.</li>
        <li>Канал → Адміністратори → Додати → <b>@dominium_landing_page_bot</b>, право «Публікувати повідомлення».</li>
        <li>Надішліть адресу каналу програмісту: він пропише її на сервері, і фабрика запрацює.</li>
      </ol>
    </div>
  )
}

function ChannelTab() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async ({ keepError = false } = {}) => {
    try {
      const response = await apiClient.get(apiEndpoints.adminChannel)
      setData(response.data)
      if (!keepError) setError('')
    } catch (loadError) {
      setError(loadError?.message || 'Не вдалося завантажити налаштування каналу.')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const save = async (patch) => {
    setBusy(true)
    try {
      const response = await apiClient.postJson(apiEndpoints.adminChannel, patch)
      setData(response.data)
      setNote('Збережено.')
      setError('')
      return true
    } catch (saveError) {
      setError(saveError?.message || 'Не вдалося зберегти.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const publishNext = async () => {
    setBusy(true)
    setNote('Публікуємо…')
    try {
      const response = await apiClient.postJson(apiEndpoints.adminChannelNext, {})
      setData(response.data)
      setNote('Готово: пост у каналі.')
      setError('')
    } catch (sendError) {
      setNote('')
      setError(sendError?.message || 'Не вдалося опублікувати.')
      await load({ keepError: true }) // the failed try shows up in the history
    } finally {
      setBusy(false)
    }
  }

  if (!data) {
    return error ? <p className="ch-error" role="alert">{error}</p> : <p className="ch-muted">Завантаження…</p>
  }
  return (
    <div className="ch">
      {!data.configured ? <ConnectSteps /> : null}
      <ChannelToday data={data} busy={busy} onNext={publishNext} />
      {error ? <p className="ch-error" role="alert">{error}</p> : null}
      {note && !error ? <p className="ch-note" role="status">{note}</p> : null}
      <div className="ch-grid">
        <ChannelRules key={JSON.stringify(data.settings)} settings={data.settings} busy={busy} onSave={save} />
        <ChannelQueue items={data.queue} />
      </div>
      <ChannelBot bot={data.bot} busy={busy} onSave={save} />
      <ChannelHistory posts={data.posts} />
    </div>
  )
}

export default ChannelTab
