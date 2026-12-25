const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const seed = {
  currentUserId: 'u1',
  users: [
    { id: 'u1', name: 'Alex Morgan', handle: 'alexmorgan', bio: 'Making little things that make a big difference. ✨ Product designer, plant parent, enthusiastic overthinker.', avatar: 'AM', color: '#df8268', location: 'Brooklyn, NY', followers: ['u2', 'u3', 'u4'], following: ['u2', 'u3'], joined: 'March 2022' },
    { id: 'u2', name: 'Jamie Chen', handle: 'jamiechen', bio: 'Finding beauty in the everyday. Photographer & weekend wanderer.', avatar: 'JC', color: '#6c8c73', location: 'Portland, OR', followers: ['u1', 'u3'], following: ['u1', 'u4'], joined: 'June 2021' },
    { id: 'u3', name: 'Sam Rivera', handle: 'samrivera', bio: 'Coffee first, questions later. Building thoughtful things on the internet.', avatar: 'SR', color: '#b38a57', location: 'Austin, TX', followers: ['u1', 'u4'], following: ['u1', 'u2'], joined: 'January 2023' },
    { id: 'u4', name: 'Taylor Park', handle: 'taylorpark', bio: 'Books, long walks, and a good playlist.', avatar: 'TP', color: '#8780ae', location: 'Seattle, WA', followers: ['u2'], following: ['u1', 'u3'], joined: 'September 2022' }
  ],
  posts: [
    { id: 'p1', userId: 'u2', text: 'A slow morning, a fresh roll of film, and absolutely nowhere to be. Sometimes that’s the whole plan. 🌿', image: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1100&q=85', createdAt: Date.now() - 1000 * 60 * 42, likes: ['u1', 'u3', 'u4'], comments: [{ id: 'c1', userId: 'u3', text: 'This is your sign to take the long way home.', createdAt: Date.now() - 1000 * 60 * 22 }] },
    { id: 'p2', userId: 'u3', text: 'Small reminder: you don’t have to have it all figured out to take the next step. 🌱', image: '', createdAt: Date.now() - 1000 * 60 * 60 * 4, likes: ['u1', 'u2'], comments: [{ id: 'c2', userId: 'u1', text: 'Needed this today. Thank you 💛', createdAt: Date.now() - 1000 * 60 * 60 * 3 }] },
    { id: 'p3', userId: 'u4', text: 'Currently romanticizing my reading list like I don’t have three books half-finished on my nightstand 📚', image: '', createdAt: Date.now() - 1000 * 60 * 60 * 24, likes: ['u2'], comments: [] }
  ]
};
function load() { try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2)); return JSON.parse(JSON.stringify(seed)); } }
let db = load();
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); }
function user(id) { return db.users.find(u => u.id === id); }
function safeUser(u) { const { id, name, handle, bio, avatar, color, location, followers, following, joined } = u; return { id, name, handle, bio, avatar, color, followers: followers.length, following: following.length, joined, isFollowing: user(db.currentUserId).following.includes(id) }; }
function presentPost(p) { return { ...p, author: safeUser(user(p.userId)), liked: p.likes.includes(db.currentUserId), likeCount: p.likes.length, comments: p.comments.map(c => ({ ...c, author: safeUser(user(c.userId)) })).sort((a,b) => a.createdAt-b.createdAt) }; }
app.get('/api/bootstrap', (req, res) => res.json({ currentUser: safeUser(user(db.currentUserId)), users: db.users.map(safeUser), posts: db.posts.map(presentPost).sort((a,b) => b.createdAt-a.createdAt) }));
app.get('/api/users/:id', (req, res) => { const u = user(req.params.id); if (!u) return res.status(404).json({ error: 'Person not found' }); res.json({ user: safeUser(u), posts: db.posts.filter(p => p.userId === u.id).map(presentPost).sort((a,b) => b.createdAt-a.createdAt) }); });
app.post('/api/posts', (req, res) => { const text = String(req.body.text || '').trim(); if (!text || text.length > 500) return res.status(400).json({ error: 'Write something up to 500 characters.' }); const p = { id: 'p' + Date.now(), userId: db.currentUserId, text, image: '', createdAt: Date.now(), likes: [], comments: [] }; db.posts.push(p); save(); res.status(201).json(presentPost(p)); });
app.post('/api/posts/:id/like', (req, res) => { const p = db.posts.find(x => x.id === req.params.id); if (!p) return res.status(404).json({ error: 'Post not found' }); const i = p.likes.indexOf(db.currentUserId); i < 0 ? p.likes.push(db.currentUserId) : p.likes.splice(i, 1); save(); res.json({ liked: i < 0, likeCount: p.likes.length }); });
app.post('/api/posts/:id/comments', (req, res) => { const p = db.posts.find(x => x.id === req.params.id), text = String(req.body.text || '').trim(); if (!p) return res.status(404).json({ error: 'Post not found' }); if (!text || text.length > 280) return res.status(400).json({ error: 'Write a comment up to 280 characters.' }); const c = { id: 'c' + Date.now(), userId: db.currentUserId, text, createdAt: Date.now() }; p.comments.push(c); save(); res.status(201).json({ ...c, author: safeUser(user(c.userId)) }); });
app.post('/api/users/:id/follow', (req, res) => { const u = user(req.params.id), me = user(db.currentUserId); if (!u || u.id === me.id) return res.status(400).json({ error: 'You can’t follow this person.' }); const i = me.following.indexOf(u.id); if (i < 0) { me.following.push(u.id); u.followers.push(me.id); } else { me.following.splice(i, 1); u.followers = u.followers.filter(id => id !== me.id); } save(); res.json({ following: i < 0, followers: u.followers.length }); });
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`Gather is running at http://localhost:${PORT}`));
