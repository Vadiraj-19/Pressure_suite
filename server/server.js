// server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch(err => console.error("❌ DB connection error:", err));

// Multer config (kept memory storage for now)
// TODO: switch to diskStorage if memory becomes an issue
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,   // ~10MB
    fieldSize: 20 * 1024 * 1024,  // ~20MB text
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only images allowed'), false);
  }
});

// PressureTest schema
const pressureTestSchema = new mongoose.Schema({
  projectName: { type: String, required: true },
  documentNo:  { type: String, default: '1' },
  reportNo:    String,
  startDate:   { type: Date, default: Date.now },
  endDate:     Date,
  floors: [{
    floorName: { type: String, required: true },
    locations: [{
      locationName: { type: String, required: true },
      startPressure:{ type: Number, required: true },
      endPressure:  Number,
      startImage:   String,
      endImage:     String,
      startDateTime:{ type: Date, default: Date.now },
      endDateTime:  Date,
    }]
  }],
  status:   { type: String, enum: ['ongoing','completed'], default:'ongoing' },
  result:   { type: String, enum: ['accepted','rejected'] },
  comments: String,
  pressureHoldingTime:String,
  drawingReferenceNo: String,
  // notes: String,  // FIXME: not sure if we really need this
}, { timestamps: true });

const PressureTest = mongoose.model('PressureTest', pressureTestSchema);

// ROUTES

// Get all tests
app.get('/api/pressure-tests', async (req, res) => {
  try {
    const tests = await PressureTest.find().sort({ createdAt:-1 });
    res.json(tests);
  } catch(e) {
    console.error('Error fetching all tests', e);
    res.status(500).json({ error: e.message });
  }
});

// Get ongoing
app.get('/api/pressure-tests/ongoing', async (req, res) => {
  try {
    const tests = await PressureTest.find({ status:'ongoing' }).sort({ createdAt:-1 });
    res.json(tests);
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// Get by ID
app.get('/api/pressure-tests/:id', async (req, res) => {
  try {
    const test = await PressureTest.findById(req.params.id);
    if (!test) return res.status(404).json({ error:'Not found' });
    res.json(test);
  } catch(e) {
    console.warn('Fetch by ID failed:', e.message);
    res.status(500).json({ error:e.message });
  }
});

// Create new test
app.post('/api/pressure-tests', upload.any(), async (req, res) => {
  try {
    console.log('create req body', req.body);
    console.log('files:', req.files.map(f => f.fieldname));
    const { projectName, floors } = req.body;
    const parsed = JSON.parse(floors);

    // Upload start images
    for (let i=0; i<parsed.length; i++) {
      for (let j=0; j<parsed[i].locations.length; j++) {
        const field = `floors[${i}].locations[${j}].startImage`;
        const file = req.files.find(f=>f.fieldname===field);
        if (file) {
          try {
            const result = await new Promise((resv, rej) => {
              cloudinary.uploader.upload_stream(
                { resource_type:'image', folder:'pressure-tests' },
                (err, r) => err ? rej(err) : resv(r)
              ).end(file.buffer);
            });
            parsed[i].locations[j].startImage = result.secure_url;
          } catch(err) {
            console.error('Cloudinary upload fail (start)', err.message);
          }
        }
      }
    }

    const newTest = new PressureTest({ projectName, floors:parsed });
    await newTest.save();
    res.status(201).json(newTest);
  } catch(e) {
    console.error('Create test failed', e);
    res.status(500).json({ error:e.message });
  }
});

// Update (end test)
app.put('/api/pressure-tests/:id', upload.any(), async (req, res) => {
  try {
    const { floors, result, comments, pressureHoldingTime, drawingReferenceNo } = req.body;
    if (!floors || !result) {
      return res.status(400).json({ error:'Missing fields' });
    }

    let parsed = JSON.parse(floors);

    // Upload end images (same loop as above, could DRY this later)
    for (let i=0; i<parsed.length; i++) {
      for (let j=0; j<parsed[i].locations.length; j++) {
        const field = `floors[${i}].locations[${j}].endImage`;
        const file = req.files.find(f=>f.fieldname===field);
        if (file) {
          try {
            const uploadRes = await new Promise((resv, rej) => {
              cloudinary.uploader.upload_stream(
                { resource_type:'image', folder:'pressure-tests' },
                (err, r) => err ? rej(err) : resv(r)
              ).end(file.buffer);
            });
            parsed[i].locations[j].endImage = uploadRes.secure_url;
          } catch(err) {
            console.error('End image upload fail', err);
            parsed[i].locations[j].endImage = null; // quick fallback
          }
        }
      }
    }

    const updateData = {
      floors: parsed,
      status: 'completed',
      endDate: new Date(),
      result,
      comments: comments || '',
      pressureHoldingTime: pressureHoldingTime || '',
      drawingReferenceNo: drawingReferenceNo || ''
    };

    const updated = await PressureTest.findByIdAndUpdate(
      req.params.id, updateData,
      { new:true, runValidators:true }
    );

    if (!updated) return res.status(404).json({ error:'Not found' });
    res.json(updated);

  } catch(e) {
    console.error('Update failed', e);
    res.status(500).json({ error:'Update failed', details:e.message });
  }
});

// Delete test
app.delete('/api/pressure-tests/:id', async (req, res) => {
  try {
    const del = await PressureTest.findByIdAndDelete(req.params.id);
    if (!del) return res.status(404).json({ error:'Not found' });
    res.json({ message:'Deleted' });
  } catch(e) {
    console.error('Delete failed', e);
    res.status(500).json({ error:e.message });
  }
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
