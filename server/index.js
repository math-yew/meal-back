const fs = require('fs');
const path = require('path');
const app = require('./app');
const { port } = require('./config');

if (!fs.existsSync(path.join(__dirname, '../dist/index.html'))) {
    console.log('Run "npm run build" first');
}

app.listen(port, (err) => {
    if (err) throw err; // Express passes a failed start here, such as the port being taken
    console.log(`Server running on port ${port}`);
});
