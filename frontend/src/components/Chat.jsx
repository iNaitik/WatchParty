import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

export default function Chat({ connected, messages, onSend }) {
  const [draft, setDraft] = useState('')
  const list = useRef(null)

  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight
  }, [messages])

  function submit(event) {
    event.preventDefault()
    if (draft.trim() && onSend(draft.trim())) setDraft('')
  }

  return (
    <aside className="chat">
      <div className="chat-head">
        <h2>
          <Icon name="chat" size={18} /> Room chat
        </h2>
        <span className="traffic-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </div>
      <div className="chat-log" role="log" aria-label="Room messages" ref={list}>
        {messages.length === 0 && (
          <div className="chat-empty">
            <Icon name="chat" size={28} />
            <p>No messages yet. Say hello to your room.</p>
          </div>
        )}
        {messages.map((item) => (
          <div className={'chat-line' + (item.mine ? ' mine' : '')} key={item.id}>
            <small>{item.mine ? 'You' : 'Room member'}</small>
            <p>{item.message}</p>
          </div>
        ))}
      </div>
      <form onSubmit={submit}>
        <input
          aria-label="Chat message"
          placeholder="Write a message…"
          value={draft}
          maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          disabled={!connected}
        />
        <button
          className="primary icon-button"
          disabled={!connected || !draft.trim()}
          aria-label="Send message"
        >
          <Icon name="arrow" size={16} />
        </button>
      </form>
    </aside>
  )
}
