const fs = require('fs');
const path = require('path');

// Helper function to recursively copy a directory
function copyDir(src, dest) {
    if (!fs.existsSync(dest)) {
        fs.mkdirSync(dest, { recursive: true });
    }
    const entries = fs.readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);

        if (entry.isDirectory()) {
            copyDir(srcPath, destPath);
        } else {
            fs.copyFileSync(srcPath, destPath);
        }
    }
}

function generateSongsJson() {
    const audioDir = path.join(__dirname, 'audio');
    const publicDir = path.join(__dirname, 'public');
    const publicAudioDir = path.join(publicDir, 'audio');

    try {
        if (!fs.existsSync(audioDir)) {
            console.error('Audio directory not found.');
            return;
        }

        console.log('Copying audio files to public directory...');
        copyDir(audioDir, publicAudioDir);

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

        const outputPath = path.join(publicDir, 'songs.json');
        fs.writeFileSync(outputPath, JSON.stringify(songs, null, 2));
        console.log(`Successfully generated ${outputPath}`);
    } catch (err) {
        console.error('Error during build:', err);
    }
}

generateSongsJson();
