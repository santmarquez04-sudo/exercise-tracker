console.log("START");

require('dotenv').config();

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 7777;

let collection = null;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Check server and MongoDB connection
app.get('/api/status', (req, res) => {
    res.json({
        server: 'running',
        mongodb: collection ? 'connected' : 'not connected'
    });
});

// Check that MongoDB is connected
function requireDatabase(req, res, next) {
    if (!collection) {
        return res.status(503).json({
            error: 'MongoDB is not connected'
        });
    }
    next();
}

// Validate exercise information
function validateExercise(body) {
    const exerciseid = String(body.exerciseid ?? '').trim();
    const type = String(body.type ?? '').trim();
    const duration = Number(body.duration);
    const calories = Number(body.calories);
    const effort = String(body.effort ?? '').trim();
    const comments = String(body.comments ?? '').trim();

    if (
        !exerciseid ||
        !type ||
        body.duration === undefined ||
        body.duration === '' ||
        body.calories === undefined ||
        body.calories === '' ||
        !Number.isFinite(duration) ||
        duration < 0 ||
        !Number.isFinite(calories) ||
        calories < 0 ||
        !['Low', 'Medium', 'High'].includes(effort)
    ) {
        return null;
    }

    return {
        exerciseid,
        type,
        duration,
        calories,
        effort,
        comments
    };
}

// CREATE - Add an exercise
app.post('/create', requireDatabase, async (req, res) => {
    const exercise = validateExercise(req.body || {});

    if (!exercise) {
        return res.status(400).json({
            error: 'Invalid exercise information'
        });
    }

    try {
        await collection.insertOne(exercise);

        res.status(201).json({
            message: 'Exercise created successfully!'
        });

    } catch (error) {
        console.error('Create error:', error.message);

        if (error.code === 11000) {
            return res.status(409).json({
                error: 'Exercise ID already exists'
            });
        }

        res.status(500).json({
            error: 'Could not create exercise'
        });
    }
});

// RETRIEVE - View all exercises
app.get('/retrieve', requireDatabase, async (req, res) => {
    try {
        const exercises = await collection
            .find({}, { projection: { _id: 0 } })
            .sort({ exerciseid: 1 })
            .toArray();

        res.json(exercises);

    } catch (error) {
        console.error('Retrieve error:', error.message);

        res.status(500).json({
            error: 'Could not retrieve exercises'
        });
    }
});

// RETRIEVE ONE - Find exercise by ID
app.get('/retrieve-one/:exerciseid', requireDatabase, async (req, res) => {
    try {
        const exercise = await collection.findOne(
            { exerciseid: req.params.exerciseid },
            { projection: { _id: 0 } }
        );

        if (!exercise) {
            return res.status(404).json({
                error: 'Exercise not found'
            });
        }

        res.json(exercise);

    } catch (error) {
        console.error('Find error:', error.message);

        res.status(500).json({
            error: 'Could not find exercise'
        });
    }
});

// UPDATE - Edit an exercise
app.put('/update', requireDatabase, async (req, res) => {
    const exercise = validateExercise(req.body || {});

    if (!exercise) {
        return res.status(400).json({
            error: 'Invalid exercise information'
        });
    }

    const { exerciseid, ...changes } = exercise;

    try {
        const result = await collection.updateOne(
            { exerciseid },
            { $set: changes }
        );

        if (!result.matchedCount) {
            return res.status(404).json({
                error: 'Exercise not found'
            });
        }

        res.json({
            message: 'Exercise updated successfully!'
        });

    } catch (error) {
        console.error('Update error:', error.message);

        res.status(500).json({
            error: 'Could not update exercise'
        });
    }
});

// DELETE - Remove an exercise
app.delete('/delete/:exerciseid', requireDatabase, async (req, res) => {
    try {
        const result = await collection.deleteOne({
            exerciseid: req.params.exerciseid
        });

        if (!result.deletedCount) {
            return res.status(404).json({
                error: 'Exercise not found'
            });
        }

        res.json({
            message: 'Exercise deleted successfully!'
        });

    } catch (error) {
        console.error('Delete error:', error.message);

        res.status(500).json({
            error: 'Could not delete exercise'
        });
    }
});

// Start the website
app.listen(PORT, () => {
    console.log('Exercise Tracker Running!');
    console.log('http://localhost:7777');
});

// Connect to MongoDB Atlas
async function connectDatabase() {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
        console.error('MONGODB_URI is missing from .env');
        return;
    }

    try {
        // Load MongoDB only when connecting
        console.log("BEFORE MONGO");
        const { MongoClient } = require('mongodb');
        console.log("AFTER MONGO");

        const client = new MongoClient(uri, {
            serverSelectionTimeoutMS: 10000
        });

        await client.connect();

        // Your MongoDB database and collection
        const db = client.db('final');
        const exercises = db.collection('workout');

        await exercises.createIndex(
            { exerciseid: 1 },
            { unique: true }
        );

        collection = exercises;

        console.log('MongoDB Atlas connected successfully!');
        console.log('Database: final');
        console.log('Collection: workout');

    } catch (error) {
        console.error('MongoDB connection failed:', error.message);
    }
}

// MongoDB temporarily disabled for localhost testing
connectDatabase();