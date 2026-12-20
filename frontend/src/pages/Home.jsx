import { useNavigate } from "react-router-dom"
import { useState } from "react"

function Home() {
    const navigate = useNavigate()
    const [roomCode, setRoomCode] = useState("")
    const [error, setError] = useState("")
    const [isCreating, setIsCreating] = useState(false)

    async function handleCreateRoom() {
        setIsCreating(true)
        setError("")

        try {
            const response = await fetch('http://localhost:8000/rooms', {
                method: 'POST',
            })

            if (!response.ok) {
                setError("Failed to create room")
                return
            }

            const data = await response.json()

            sessionStorage.setItem(`host_token_${data.room_id}`, data.host_token)

            navigate(`/room/${data.room_id}`)
        } 
        catch (error) {
        console.error("Error creating room:", error)
        setError("Unable to create room. Please try again.")
        } 
        finally {
            setIsCreating(false)
        }
    }

    function handleJoinRoom() {
        setError("")
        const code = roomCode.trim().toUpperCase()

        if (!/^[A-Z0-9]{6}$/.test(code)) {
            setError("Invalid room code")
            return
        }

        navigate(`/room/${code}`)
    }

    return (
        <div>
            <h1>WatchParty</h1>
            <p>Watch movies together in real time.</p>

            <button onClick={handleCreateRoom} disabled={isCreating}>
                {isCreating ? "Creating..." : "Create Room"}
            </button>
            
            <div>
                <input
                    type="text"
                    placeholder="Enter room code"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                />

                <button onClick={handleJoinRoom}>Join Room</button>
            </div>
            {error && <p style={{ color: "red" }}>{error}</p>}
        </div>
    )   
}

export default Home