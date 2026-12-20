import { useState } from 'react'
import { useParams } from 'react-router-dom'

function Room() {
  const [video, setVideo] = useState(null)
  const [videoId, setVideoId] = useState(null)
  const { roomId } = useParams()
  const [copyMessage, setCopyMessage] = useState("")

  function handleFileChange(event) {
    setVideo(event.target.files[0])
  }

  async function handleUpload() {
    const formData = new FormData();

    formData.append('file', video);

    const response = await fetch('http://localhost:8000/videos', {
      method: 'POST',
      body: formData, 
      // This is the correct way to send FormData in a POST request 
      // it automatically sets the Content-Type header to multipart/form-data
    })
    const data = await response.json()

    if (!response.ok) {
        console.error(data.detail)
        return
    }

    setVideoId(data.video_id);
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

  return (
    <div>
      <h1>WatchParty</h1>
      <p>Welcome to WatchParty!</p>
      <h2>Room ID: {roomId}</h2>
      <input type="file" accept="video/mp4" onChange={handleFileChange} />
      {videoId && (
        <video
          src={`http://localhost:8000/videos/${videoId}/stream`}
          controls
          width="600"
        />
      )}
      <button disabled={!video} onClick={handleUpload}>Upload</button>
      <button onClick={handleCopyLink}>Copy Invitation Link</button>
      {copyMessage && <p>{copyMessage}</p>}
    </div>
  )
}

export default Room