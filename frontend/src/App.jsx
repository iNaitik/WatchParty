import { useState } from 'react'

function App() {
  const [video, setVideo] = useState(null)
  const [videoId, setVideoId] = useState(null)

  function handleFileChange(event) {
    setVideo(event.target.files[0])
  }

  async function handleUpload() {
    const formaData = new FormData();

    formaData.append('file', video);

    const response = await fetch('http://localhost:8000/videos', {
      method: 'POST',
      body: formaData, 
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

  return (
    <div>
      <h1>WatchParty</h1>
      <p>Welcome to WatchParty!</p>
      <input type="file" accept="video/mp4" onChange={handleFileChange} />
      {video && (
        <video
          src={`http://localhost:8000/videos/${videoId}/stream`}
          controls
          width="600"
        />
      )}
      <button disabled={!video} onClick={handleUpload}>Upload</button>
    </div>
  )
}

export default App