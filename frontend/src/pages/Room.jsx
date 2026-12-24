import { useState, useRef, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

function Room() {
  const [video, setVideo] = useState(null)
  const [videoId, setVideoId] = useState(null)
  const { roomId } = useParams()
  const hostToken = sessionStorage.getItem(`host_token_${roomId}`)
  const [copyMessage, setCopyMessage] = useState("")
  const socketRef = useRef(null) // Actual WebSocket connection object
  const [connectionStatus, setConnectionStatus] = useState("connecting") // Information displayed to the user
  const navigate = useNavigate()
  const [message, setMessage] = useState("") // Message to display to the user
  const [messages, setMessages] = useState([]) // Array of messages received from the server
  const chatRef = useRef(null)
  const videoRef = useRef(null)
  const isRemoteAction = useRef({
    play: false,
    pause: false,
    seek: false
  })

  useEffect(() => {

    setConnectionStatus("connecting")
    const socket = new WebSocket(`ws://localhost:8000/ws/${roomId}`)
    socketRef.current = socket
    
    // Server accepts the connection and sends a confirmation message
    socket.onopen = () => {
      console.log("Connected to WebSocket server")
      setConnectionStatus("connected")
    }

    // Handle playback events from the server
    function handlePlaybackEvent(data) {
      const video = videoRef.current
      if (!video) return

      //Position synchronization

      const difference = Math.abs(video.currentTime - data.position)
      if (difference > 0.5 || (data.type === "seek" && difference > 0)) {
        isRemoteAction.current.seek = true
        video.currentTime = data.position
      }

      //Pause Handling
      if (data.type === "pause" && !video.paused) {
        isRemoteAction.current.pause = true
        video.pause()
      }

      //Play Handling
      if (data.type === "play" && video.paused) {
        isRemoteAction.current.play = true
        video.play().catch(err => {
          isRemoteAction.current.play = false
          console.error("Error playing video:", err)
        })
      }
    
    }


    // Server sends messages to the client
    socket.onmessage = (event) => {
      const data = JSON.parse(event.data)
      console.log("Received:", data)
      if (data.type === "video_selected") {
        setVideoId(data.video_id)
      }
      else if (data.type === "chat") {
        setMessages(prev => [...prev, {
          message: data.message,
          sender: "Other"
        }].slice(-100)) // Keep only the last 100 messages
      }
      else if (["play", "pause", "seek"].includes(data.type)) {
        handlePlaybackEvent(data)
      }
    }

    // Handle WebSocket errors
    socket.onerror = (error) => {
      console.log("WebSocket error:", error)
    }

    // Server closes the connection
    socket.onclose = (event) => {
      console.log("WebSocket connection closed:",event.code, event.reason)
      setConnectionStatus("disconnected")
    }

    return () => {
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null

        socket.close()
        socketRef.current = null
    }
    
  }, [roomId])

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight
    }
  }, [messages])

  function handleFileChange(event) {
    setVideo(event.target.files[0])
  }

  async function handleUpload() {
    const formData = new FormData();

    formData.append('file', video);

    const response = await fetch(`http://localhost:8000/rooms/${roomId}/videos`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${hostToken}` // Include the host token in the Authorization header
      },

      body: formData, 
      // This is the correct way to send FormData in a POST request 
      // it automatically sets the Content-Type header to multipart/form-data
    })
    const data = await response.json()

    if (!response.ok) {
        console.error(data.detail)
        return
    }

  }

  async function handleCopyLink() {
    try {
      const url = window.location.href
      await navigator.clipboard.writeText(url)
      setCopyMessage("Invitation link copied to clipboard!")
    }
    catch (error) {
      console.error("Failed to copy room ID:", error)
      setCopyMessage("Failed to copy room ID.")
    }
  }

  if (connectionStatus === "connecting") {
    return <h2>Connecting to room...</h2>
  }

  if (connectionStatus === "disconnected") {
    return(
      <div>
        <h2>Disconnected from room</h2>
        <button onClick={() => navigate("/")}>Go back to Home</button>
      </div>
    )
  }

  // Chat Functionality
  function handleSendMessage() {
    const trimmedMessage = message.trim()
    if (!trimmedMessage) return // Don't send empty messages
    
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      console.error("WebSocket is not open")
      return
    }

    socketRef.current.send(JSON.stringify({
      type: "chat",
      message: message.trim()
    }))

    setMessages(prev => [...prev,
      {
        message: trimmedMessage,
        sender: "You"
      }
    ].slice(-100))

    setMessage("") // Clear the input field after sending
  }

  // Video Playback Functionality
  function sendPlaybackEvent(eventType) {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      console.error("WebSocket is not open")
      return
    }
    if (!videoRef.current) {
      console.error("Video element is not available")
      return
    }
    if (isRemoteAction.current[eventType]) {
      isRemoteAction.current[eventType] = false
      return
    }
    const currentTime = videoRef.current.currentTime

    socketRef.current.send(JSON.stringify({
      type: eventType,
      position: currentTime
    }))
  }



  return (
    <div>
      <h1>WatchParty</h1>
      <p>Welcome to WatchParty!</p>
      <h2>Room ID: {roomId}</h2>
      <p>Connection Status: {connectionStatus}</p>
      {hostToken && (
        <div>
          <input type="file" 
            accept="video/mp4" 
            onChange={handleFileChange} 
          />
          <button disabled={!video} onClick={handleUpload}>Upload</button>
        </div>
      )}
      
      {videoId && (
        <video
          ref={videoRef}
          src={`http://localhost:8000/videos/${videoId}/stream`}
          controls
          width="600"
          onPlay={() => {
            sendPlaybackEvent("play")
          }}
          onPause={() => {
            sendPlaybackEvent("pause")
          }}
          onSeeked={() => {
            sendPlaybackEvent("seek")
          }}
        />
      )}

      <div>
        <h3>Room Chat</h3>
        <div ref={chatRef} style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid #ccc', padding: '10px' }}>
          {messages.map((msg, index) => (
            <p key={index}>
              <strong>{msg.sender}:</strong> {msg.message}
            </p>
          ))}
        </div>
      </div>

      <input type="text" placeholder='type a message...' maxLength={500}
      value={message} onChange={(e) => setMessage(e.target.value)}
      onKeyDown={(event) => {if (event.key === "Enter") {handleSendMessage()}}}/>

      <button disabled={!message.trim()} 
        onClick={handleSendMessage}>Send</button>
      
      <button onClick={handleCopyLink}>Copy Invitation Link</button>
      {copyMessage && <p>{copyMessage}</p>}
    </div>
  )
}

export default Room