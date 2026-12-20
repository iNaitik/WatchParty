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

  useEffect(() => {

    setConnectionStatus("connecting")
    const socket = new WebSocket(`ws://localhost:8000/ws/${roomId}`)
    socketRef.current = socket
    
    // Server accepts the connection and sends a confirmation message
    socket.onopen = () => {
      console.log("Connected to WebSocket server")
      setConnectionStatus("connected")
    }

    // Server sends messages to the client
    socket.onmessage = (event) => {
      const data = JSON.parse(event.data)
      if (data.type === "video_selected") {
        setVideoId(data.video_id)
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
          src={`http://localhost:8000/videos/${videoId}/stream`}
          controls
          width="600"
        />
      )}
      <button onClick={handleCopyLink}>Copy Invitation Link</button>
      {copyMessage && <p>{copyMessage}</p>}
    </div>
  )
}

export default Room