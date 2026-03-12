const mockList = [
  {
    url: '/api/recycle/loadRecycleList/',
    method: 'get',
    response: () => {
      return {
        code: 2000,
        data: {
          total: 5,
          list: [
            {
              id: 1,
              fileId: 'rf1',
              filename: '旧版本文档',
              fileType: 0,
              folderType: 1,
              fileSize: 0,
              deleteTime: '2024-01-14 15:30:00',
              originalParentId: 1
            },
            {
              id: 2,
              fileId: 'rf2',
              filename: '测试文件.docx',
              fileType: 8,
              folderType: 0,
              fileSize: 102400,
              deleteTime: '2024-01-13 10:20:00',
              originalParentId: 2
            },
            {
              id: 3,
              fileId: 'rf3',
              filename: '截图.png',
              fileType: 1,
              folderType: 0,
              fileSize: 512000,
              deleteTime: '2024-01-12 16:45:00',
              originalParentId: 3
            },
            {
              id: 4,
              fileId: 'rf4',
              filename: '临时文件.zip',
              fileType: 9,
              folderType: 0,
              fileSize: 2097152,
              deleteTime: '2024-01-11 09:00:00',
              originalParentId: 4
            },
            {
              id: 5,
              fileId: 'rf5',
              filename: '废稿.psd',
              fileType: 0,
              folderType: 0,
              fileSize: 15728640,
              deleteTime: '2024-01-10 14:30:00',
              originalParentId: 2
            }
          ]
        },
        msg: '获取成功'
      }
    }
  },
  {
    url: '/api/recycle/recoverFile/:id',
    method: 'put',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '恢复成功'
      }
    }
  },
  {
    url: '/api/recycle/delFile/:id',
    method: 'delete',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '删除成功'
      }
    }
  }
]

export default mockList
