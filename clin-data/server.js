const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 连接数据库（如果文件不存在会自动创建）
const db = new sqlite3.Database('./data.db');

// 初始化表结构
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS studies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    timePoints TEXT,
    fields TEXT,
    createdAt INTEGER
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    studyId TEXT NOT NULL,
    subjectId TEXT NOT NULL,
    name TEXT,
    enrolledAt TEXT,
    status TEXT,
    sex TEXT,
    notes TEXT,
    FOREIGN KEY(studyId) REFERENCES studies(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    studyId TEXT NOT NULL,
    subjId TEXT NOT NULL,
    tp TEXT NOT NULL,
    data TEXT,
    createdAt INTEGER,
    updatedAt INTEGER,
    FOREIGN KEY(studyId) REFERENCES studies(id) ON DELETE CASCADE,
    FOREIGN KEY(subjId) REFERENCES subjects(id) ON DELETE CASCADE
  )`);
});

// ---------- API 路由 ----------
// 获取所有数据
app.get('/api/data', (req, res) => {
  console.log('[API] 请求 /api/data');
  
  // 使用 all 方法直接获取数组，避免使用 json_group_array
  db.all('SELECT * FROM studies', [], (err, studies) => {
    if (err) {
      console.error('查询 studies 失败:', err);
      return res.status(500).json({ error: err.message });
    }
    console.log(`查到 ${studies.length} 个研究`);
    
    db.all('SELECT * FROM subjects', [], (err, subjects) => {
      if (err) {
        console.error('查询 subjects 失败:', err);
        return res.status(500).json({ error: err.message });
      }
      console.log(`查到 ${subjects.length} 个受试者`);
      
      db.all('SELECT * FROM records', [], (err, records) => {
        if (err) {
          console.error('查询 records 失败:', err);
          return res.status(500).json({ error: err.message });
        }
        console.log(`查到 ${records.length} 条记录`);
        
        // 将 timePoints 和 fields 字段从 JSON 字符串解析为数组
        const parsedStudies = studies.map(s => ({
          ...s,
          timePoints: s.timePoints ? JSON.parse(s.timePoints) : [],
          fields: s.fields ? JSON.parse(s.fields) : []
        }));
        
        // 将 records 中的 data 字段从 JSON 字符串解析为对象
        const parsedRecords = records.map(r => ({
          ...r,
          data: r.data ? JSON.parse(r.data) : {}
        }));
        
        res.json({
          studies: parsedStudies,
          subjects: subjects,
          records: parsedRecords
        });
      });
    });
  });
});

// 创建研究
app.post('/api/studies', (req, res) => {
  const { name, description, timePoints, fields } = req.body;
  const id = Date.now().toString(36) + Math.random().toString(36).substr(2, 8);
  const createdAt = Date.now();
  const stmt = db.prepare('INSERT INTO studies VALUES (?, ?, ?, ?, ?, ?)');
  stmt.run(id, name, description, JSON.stringify(timePoints || []), JSON.stringify(fields || []), createdAt, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id, name, description, timePoints, fields, createdAt });
  });
  stmt.finalize();
});

// 更新研究
app.put('/api/studies/:id', (req, res) => {
  const { id } = req.params;
  const { name, description, timePoints, fields } = req.body;
  const stmt = db.prepare('UPDATE studies SET name=?, description=?, timePoints=?, fields=? WHERE id=?');
  stmt.run(name, description, JSON.stringify(timePoints || []), JSON.stringify(fields || []), id, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Study not found' });
    res.json({ message: 'updated' });
  });
  stmt.finalize();
});

// 删除研究
app.delete('/api/studies/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM studies WHERE id=?', id, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'deleted' });
  });
});

// 创建受试者
app.post('/api/subjects', (req, res) => {
  const { studyId, subjectId, name, enrolledAt, status, sex, notes } = req.body;
  const id = Date.now().toString(36) + Math.random().toString(36).substr(2, 8);
  const stmt = db.prepare('INSERT INTO subjects VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  stmt.run(id, studyId, subjectId, name, enrolledAt, status, sex, notes, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id, studyId, subjectId, name, enrolledAt, status, sex, notes });
  });
  stmt.finalize();
});

// 更新受试者
app.put('/api/subjects/:id', (req, res) => {
  const { id } = req.params;
  const { studyId, subjectId, name, enrolledAt, status, sex, notes } = req.body;
  const stmt = db.prepare('UPDATE subjects SET studyId=?, subjectId=?, name=?, enrolledAt=?, status=?, sex=?, notes=? WHERE id=?');
  stmt.run(studyId, subjectId, name, enrolledAt, status, sex, notes, id, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'updated' });
  });
  stmt.finalize();
});

// 删除受试者
app.delete('/api/subjects/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM subjects WHERE id=?', id, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'deleted' });
  });
});

// 保存/更新记录
app.post('/api/records', (req, res) => {
  const { id, studyId, subjId, tp, data, createdAt, updatedAt } = req.body;
  if (id) {
    const stmt = db.prepare('UPDATE records SET studyId=?, subjId=?, tp=?, data=?, updatedAt=? WHERE id=?');
    stmt.run(studyId, subjId, tp, JSON.stringify(data), updatedAt, id, function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: 'updated' });
    });
    stmt.finalize();
  } else {
    const newId = Date.now().toString(36) + Math.random().toString(36).substr(2, 8);
    const stmt = db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?)');
    stmt.run(newId, studyId, subjId, tp, JSON.stringify(data), createdAt, updatedAt, function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: newId, studyId, subjId, tp, data, createdAt, updatedAt });
    });
    stmt.finalize();
  }
});

// 删除记录
app.delete('/api/records/:id', (req, res) => {
  const { id } = req.params;
  db.run('DELETE FROM records WHERE id=?', id, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'deleted' });
  });
});

// 导出备份
app.get('/api/backup/export', (req, res) => {
  db.all('SELECT * FROM studies', [], (err, studies) => {
    if (err) {
      console.error('查询 studies 失败:', err);
      return res.status(500).json({ error: err.message });
    }
    db.all('SELECT * FROM subjects', [], (err, subjects) => {
      if (err) {
        console.error('查询 subjects 失败:', err);
        return res.status(500).json({ error: err.message });
      }
      db.all('SELECT * FROM records', [], (err, records) => {
        if (err) {
          console.error('查询 records 失败:', err);
          return res.status(500).json({ error: err.message });
        }
        try {
          // 解析 JSON 字段
          const parsedStudies = studies.map(s => ({
            ...s,
            timePoints: s.timePoints ? JSON.parse(s.timePoints) : [],
            fields: s.fields ? JSON.parse(s.fields) : []
          }));
          const parsedRecords = records.map(r => ({
            ...r,
            data: r.data ? JSON.parse(r.data) : {}
          }));
          const backup = {
            studies: parsedStudies,
            subjects: subjects,
            records: parsedRecords,
            exportedAt: new Date().toISOString()
          };
          res.json(backup);
        } catch (parseErr) {
          console.error('解析数据失败:', parseErr);
          res.status(500).json({ error: '数据解析失败' });
        }
      });
    });
  });
});

// 导入备份
app.post('/api/backup/import', (req, res) => {
  const { studies, subjects, records } = req.body;
  db.serialize(() => {
    db.run('DELETE FROM records');
    db.run('DELETE FROM subjects');
    db.run('DELETE FROM studies');
    const insertStudy = db.prepare('INSERT INTO studies VALUES (?, ?, ?, ?, ?, ?)');
    studies.forEach(s => {
      insertStudy.run(s.id, s.name, s.description, JSON.stringify(s.timePoints), JSON.stringify(s.fields), s.createdAt);
    });
    insertStudy.finalize();
    const insertSubject = db.prepare('INSERT INTO subjects VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    subjects.forEach(s => {
      insertSubject.run(s.id, s.studyId, s.subjectId, s.name, s.enrolledAt, s.status, s.sex, s.notes);
    });
    insertSubject.finalize();
    const insertRecord = db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?)');
    records.forEach(r => {
      insertRecord.run(r.id, r.studyId, r.subjId, r.tp, JSON.stringify(r.data), r.createdAt, r.updatedAt);
    });
    insertRecord.finalize();
    res.json({ message: 'imported' });
  });
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});