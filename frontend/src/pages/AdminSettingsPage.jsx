import React, { useEffect, useState } from 'react'
import client from '../api/client.js'
import { setLogLevel as applyClientLogLevel } from '../logging/logger.js'
import { logger } from '../logging/logger.js'

const LEVELS = ['INFO', 'DEBUG', 'WARNING', 'TRACE']

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '—'
  if (bytes === 0) return '0 Б'
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / Math.pow(1024, i)
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function formatPercent(value) {
  return value === null || value === undefined ? '—' : `${value.toFixed(1)}%`
}

function UsageBar({ used, total }) {
  if (!total) return null
  const pct = Math.min(100, Math.max(0, (used / total) * 100))
  const color = pct > 90 ? 'var(--sibur-orange)' : 'var(--sibur-dna)'
  return (
    <div style={{ background: '#e5e7eb', borderRadius: 6, height: 8, marginTop: 6, overflow: 'hidden' }}>
      <div style={{ width: `${pct}%`, background: color, height: '100%' }} />
    </div>
  )
}

export default function AdminSettingsPage() {
  const [level, setLevel] = useState('INFO')
  const [saving, setSaving] = useState(false)
  const [domainAuth, setDomainAuth] = useState(null)
  const [savingDomain, setSavingDomain] = useState(false)
  const [domainError, setDomainError] = useState('')
  const [domainSaved, setDomainSaved] = useState(false)

  const [metrics, setMetrics] = useState(null)
  const [metricsError, setMetricsError] = useState(null)
  const [downloadingLog, setDownloadingLog] = useState(null)

  useEffect(() => {
    client.get('/system/log-level').then((res) => {
      setLevel(res.data.level)
      applyClientLogLevel(res.data.level)
    })
    loadMetrics()
    client.get('/system/domain-auth')
      .then((res) => setDomainAuth(res.data))
      .catch(() => setDomainError('Не удалось получить настройки доменного входа'))
    // Автообновление раз в 10 секунд, без ручной кнопки — карточка должна
    // сама показывать актуальную картину, пока страница открыта.
    const timer = setInterval(loadMetrics, 10000)
    return () => clearInterval(timer)
  }, [])

  async function handleChange(newLevel) {
    setSaving(true)
    try {
      const res = await client.put('/system/log-level', { level: newLevel })
      setLevel(res.data.level)
      applyClientLogLevel(res.data.level)
      logger.info(`Уровень логирования фронтенда изменён на ${res.data.level}`, 'settings')
    } finally {
      setSaving(false)
    }
  }

  async function saveDomain(e) {
    e.preventDefault()
    setSavingDomain(true)
    setDomainError('')
    setDomainSaved(false)
    try {
      const { data } = await client.put('/system/domain-auth', { domain: domainAuth.domain })
      setDomainAuth(data)
      setDomainSaved(true)
    } catch (err) {
      setDomainError(err.response?.data?.error || 'Не удалось сохранить домен')
    } finally {
      setSavingDomain(false)
    }
  }

  function loadMetrics() {
    client.get('/system/metrics')
      .then((res) => {
        setMetrics(res.data)
        setMetricsError(null)
      })
      .catch(() => setMetricsError('Не удалось получить метрики backend'))

  }

  async function downloadLog(path, fallbackName, key) {
    setDownloadingLog(key)
    try {
      const res = await client.get(path, { responseType: 'blob' })
      const disposition = res.headers['content-disposition'] || ''
      const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
      const filename = match ? decodeURIComponent(match[1]) : fallbackName
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      logger.info(`Выгружены логи: ${filename}`, 'settings')
    } catch (err) {
      alert('Не удалось скачать логи')
    } finally {
      setDownloadingLog(null)
    }
  }

  const b = metrics

  return (
    <div>
      <h1>Настройки системы</h1>

      <form className="card" onSubmit={saveDomain}>
        <h2>Доменный вход</h2>
        {domainAuth && (
          <>
            <label>
              DNS-имя домена Active Directory
              <input value={domainAuth.domain} disabled={savingDomain} maxLength={125}
                     placeholder="corp.example.com"
                     onChange={(e) => {
                       setDomainAuth({ ...domainAuth, domain: e.target.value })
                       setDomainSaved(false)
                     }} />
            </label>
            <p className="hint">Пустое поле отключает доменный вход.</p>
            {!domainAuth.serverConfigured && <p className="hint">Адрес LDAPS-сервера ещё не задан в конфигурации сервера.</p>}
            <button type="submit" disabled={savingDomain}>Сохранить домен</button>
          </>
        )}
        {domainError && <p className="error">{domainError}</p>}
        {domainSaved && <p role="status">Домен сохранён</p>}
      </form>

      <div className="card">
        <h2>Уровень файлового логирования фронтенда</h2>
        <p className="hint">
          По умолчанию — INFO. Для отладки переключите на DEBUG/WARNING/TRACE.
          Логи хранятся на сервере 7 дней, затем архивируются (см. HLD.md, раздел 6).
        </p>
        <select value={level} disabled={saving} onChange={(e) => handleChange(e.target.value)}>
          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </div>

      <div className="card">
        <h2>Системные ресурсы</h2>
        <p className="hint">
          Нагрузка и место на диске backend-процесса. Отдельного контейнера с
          фронтендом больше нет: статику раздаёт сам backend, поэтому её размер
          показан здесь же, вместе с остальными каталогами.
        </p>
        {metricsError && <p className="error">{metricsError}</p>}
        {b && (
          <div className="metrics-grid">
            <div className="metric-tile">
              <div className="hint">CPU процесса backend</div>
              <div className="metric-value">{formatPercent(b.processCpuLoadPercent)}</div>
            </div>
            <div className="metric-tile">
              <div className="hint">CPU всего контейнера</div>
              <div className="metric-value">{formatPercent(b.systemCpuLoadPercent)}</div>
              <div className="hint">Ядер доступно: {b.availableProcessors}</div>
            </div>
            <div className="metric-tile">
              <div className="hint">Память (heap JVM)</div>
              <div className="metric-value">{formatBytes(b.heapUsedBytes)} / {formatBytes(b.heapMaxBytes)}</div>
              <UsageBar used={b.heapUsedBytes} total={b.heapMaxBytes} />
            </div>
            <div className="metric-tile">
              <div className="hint">Память контейнера</div>
              <div className="metric-value">{formatBytes(b.memoryUsedBytes)} / {formatBytes(b.memoryTotalBytes)}</div>
              <UsageBar used={b.memoryUsedBytes} total={b.memoryTotalBytes} />
            </div>
            <div className="metric-tile">
              <div className="hint">Диск (том данных)</div>
              <div className="metric-value">
                {formatBytes(b.diskTotalBytes && b.diskUsableBytes ? b.diskTotalBytes - b.diskUsableBytes : null)} / {formatBytes(b.diskTotalBytes)}
              </div>
              <UsageBar
                used={b.diskTotalBytes && b.diskUsableBytes ? b.diskTotalBytes - b.diskUsableBytes : null}
                total={b.diskTotalBytes}
              />
            </div>
            <div className="metric-tile">
              <div className="hint">База данных PostgreSQL</div>
              <div className="metric-value">{formatBytes(b.databaseBytes)}</div>
            </div>
            <div className="metric-tile">
              <div className="hint">Статика фронтенда</div>
              <div className="metric-value">{formatBytes(b.staticBytes)}</div>
            </div>
          </div>
        )}
        {b && b.dataDirs && (
          <table className="table" style={{ marginTop: 16 }}>
            <thead><tr><th>Каталог данных backend</th><th>Путь</th><th>Занято</th></tr></thead>
            <tbody>
              {b.dataDirs.map((d) => (
                <tr key={d.path}>
                  <td>{d.label}</td>
                  <td className="hint">{d.path}</td>
                  <td>{formatBytes(d.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {b && b.generatedAt && (
          <p className="hint" style={{ marginTop: 16, marginBottom: 0 }}>
            Обновляется автоматически каждые 10 секунд. Последнее обновление:{' '}
            {new Date(b.generatedAt).toLocaleTimeString('ru-RU')}
          </p>
        )}
      </div>

      <div className="card">
        <h2>Выгрузка логов</h2>
        <p className="hint">
          Скачивание архивов с файловыми логами backend и фронтенда, а также
          журнала безопасности (входы + действия пользователей) в формате CEF
          для передачи в SIEM.
        </p>
        <div className="actions">
          <button disabled={downloadingLog === 'backend'}
                  onClick={() => downloadLog('/system/logs/backend', 'backend.zip', 'backend')}>
            {downloadingLog === 'backend' ? 'Скачиваю…' : 'Логи backend'}
          </button>
          <button disabled={downloadingLog === 'frontend'}
                  onClick={() => downloadLog('/system/logs/frontend', 'frontend.zip', 'frontend')}>
            {downloadingLog === 'frontend' ? 'Скачиваю…' : 'Логи фронтенда'}
          </button>
          <button disabled={downloadingLog === 'cef'}
                  onClick={() => downloadLog('/system/logs/security-cef', 'cef.log', 'cef')}>
            {downloadingLog === 'cef' ? 'Скачиваю…' : 'Журнал безопасности (CEF)'}
          </button>
        </div>
      </div>
    </div>
  )
}
