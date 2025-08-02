require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// 🔗 Connect to MongoDB
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('✅ MongoDB connected'))
.catch(err => console.error('❌ MongoDB error:', err));

// 🧠 Poll Schema
const pollSchema = new mongoose.Schema({
  id: String,
  question: String,
  duration: Number,
  options: [
    {
      text: String,
      votes: { type: Number, default: 0 }
    }
  ],
  createdAt: { type: Date, default: Date.now }
});

const Poll = mongoose.model('Poll', pollSchema);

// 🚀 Broadcast New Poll
const broadcastPoll = (poll) => {
  io.emit('newQuestion', poll);
};

// 🔁 Update Poll Results
const updatePollResults = (poll) => {
  io.emit('updatePollResults', poll);
};

// 🧠 Socket Handling
io.on('connection', async (socket) => {
  console.log('✅ New client connected');

  // Send latest poll on join
  const latestPoll = await Poll.findOne().sort({ createdAt: -1 });
  if (latestPoll) {
    socket.emit('newQuestion', latestPoll);
  }

  // Receive new poll (admin creates)
  socket.on('send_question', async (pollData) => {
    const newPoll = new Poll({
      id: uuidv4(),
      question: pollData.question,
      duration: pollData.duration || 60,
      options: pollData.options.map((opt) => ({ text: opt.text }))
    });

    await newPoll.save();
    broadcastPoll(newPoll);
    console.log('📢 New poll sent:', newPoll.question);
  });

  // Receive a vote
  socket.on('submitVote', async ({ pollId, optionIndex }) => {
    const poll = await Poll.findOne({ id: pollId });
    if (poll && poll.options[optionIndex]) {
      poll.options[optionIndex].votes += 1;
      await poll.save();
      updatePollResults(poll);
    }
  });

  socket.on('disconnect', () => {
    console.log('❌ Client disconnected');
  });
});

// 📂 API Route: Get all polls (history)
app.get('/polls', async (req, res) => {
  const allPolls = await Poll.find().sort({ createdAt: -1 });
  res.json(allPolls);
});

// 🗑️ API Route: Delete all poll history
app.delete('/polls', async (req, res) => {
  try {
    await Poll.deleteMany({});
    res.status(200).json({ message: '✅ All poll history deleted' });
  } catch (error) {
    console.error('❌ Failed to delete poll history:', error);
    res.status(500).json({ error: 'Server error while deleting history' });
  }
});

// 🟢 Start Server
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});







