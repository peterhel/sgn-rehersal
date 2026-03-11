const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));
// Serve audio files from 'audio' directory
app.use('/audio', express.static(path.join(__dirname, 'audio')));

// API endpoint to list songs and their stems
app.get('/api/songs', (req, res) => {
    const audioDir = path.join(__dirname, 'audio');
    try {
        const songFolders = fs.readdirSync(audioDir, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);

        const songs = songFolders.map(songName => {
            const songPath = path.join(audioDir, songName);
            const stems = fs.readdirSync(songPath)
                .filter(file => file.endsWith('.wav'))
                .map(file => ({
                    name: path.parse(file).name,
                    file: file,
                    url: `/audio/${songName}/${file}`
                }));
            return { name: songName, stems };
        });

        res.json(songs);
    } catch (err) {
        console.error('Error reading audio directory:', err);
        res.status(500).json({ error: 'Failed to read songs' });
    }
});

app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});
