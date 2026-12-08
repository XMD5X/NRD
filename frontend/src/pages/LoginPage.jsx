import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { logger } from '../logging/logger.js'
import SiburLogo from '../components/SiburLogo.jsx'

export default function LoginPage() {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [domainAccount, setDomainAccount] = useState(false)
  const [error, setError] = useState('')
  const { login: doLogin } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    logger.debug(`Попытка входа пользователя ${login}`, 'auth')
    try {
      await doLogin(login, password, domainAccount)
      navigate('/')
    } catch (err) {
      const message = err.response?.data?.error || 'Ошибка входа'
      setError(message)
      logger.warning(`Неудачная попытка входа: ${message}`, 'auth')
    }
  }

  return (
    <div className="centered-form">
      <form className="card" onSubmit={handleSubmit}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <SiburLogo height={30} />
          <div className="hint" style={{ marginTop: 2 }}>НРД - Бизнес панель</div>
        </div>
        <h1>Вход в систему</h1>
        <label>
          Тип учётной записи
          <select value={String(domainAccount)} onChange={(e) => {
            setDomainAccount(e.target.value === 'true')
            setPassword('')
            setError('')
          }}>
            <option value="false">Локальная</option>
            <option value="true">Доменная (Active Directory)</option>
          </select>
        </label>
        <label>
          Логин
          <input value={login} onChange={(e) => setLogin(e.target.value)} autoFocus />
        </label>
        <label>
          Пароль
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div className="error">{error}</div>}
        <button type="submit">Войти</button>
      </form>
    </div>
  )
}
