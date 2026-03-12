const mockList = [
  {
    url: '/api/file/loadDataList/',
    method: 'get',
    response: ({ query }) => {
      const category = query.category || 'all'
      const fileList = [
        {
          id: 1,
          fileId: 'f1',
          filename: '工作文档',
          fileType: 0,
          folderType: 1,
          fileSize: 0,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-15 10:30:00',
          createUser: '测试用户'
        },
        {
          id: 2,
          fileId: 'f2',
          filename: '项目资料',
          fileType: 0,
          folderType: 1,
          fileSize: 0,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-14 15:20:00',
          createUser: '测试用户'
        },
        {
          id: 3,
          fileId: 'f3',
          filename: '个人照片',
          fileType: 0,
          folderType: 1,
          fileSize: 0,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-13 09:10:00',
          createUser: '测试用户'
        },
        {
          id: 4,
          fileId: 'f4',
          filename: '设计稿',
          fileType: 0,
          folderType: 1,
          fileSize: 0,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-12 14:40:00',
          createUser: '测试用户'
        },
        {
          id: 5,
          fileId: 'f5',
          filename: '简历.pdf',
          fileType: 7,
          folderType: 0,
          fileSize: 256000,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-11 11:25:00',
          createUser: '测试用户'
        },
        {
          id: 6,
          fileId: 'f6',
          filename: '项目计划书.docx',
          fileType: 8,
          folderType: 0,
          fileSize: 512000,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-10 16:35:00',
          createUser: '测试用户'
        },
        {
          id: 7,
          fileId: 'f7',
          filename: '数据报表.xlsx',
          fileType: 6,
          folderType: 0,
          fileSize: 384000,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-09 13:45:00',
          createUser: '测试用户'
        },
        {
          id: 8,
          fileId: 'f8',
          filename: '风景照.jpg',
          fileType: 1,
          folderType: 0,
          fileSize: 2048000,
          fileCover: '',
          parentId: 0,
          status: 2,
          createTime: '2024-01-08 10:20:00',
          createUser: '测试用户'
        },
        {
          id: 9,
          fileId: 'f9',
          filename: '产品介绍.mp4',
          fileType: 3,
          folderType: 0,
          fileSize: 52428800,
          fileCover: '',
          parentId: 0,
          status: 2,
          createTime: '2024-01-07 15:50:00',
          createUser: '测试用户'
        },
        {
          id: 10,
          fileId: 'f10',
          filename: '背景音乐.mp3',
          fileType: 4,
          folderType: 0,
          fileSize: 8192000,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-06 09:30:00',
          createUser: '测试用户'
        },
        {
          id: 11,
          fileId: 'f11',
          filename: '代码备份.zip',
          fileType: 9,
          folderType: 0,
          fileSize: 10485760,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-05 14:15:00',
          createUser: '测试用户'
        },
        {
          id: 12,
          fileId: 'f12',
          filename: '会议记录.txt',
          fileType: 5,
          folderType: 0,
          fileSize: 2048,
          fileCover: '',
          parentId: 0,
          status: 1,
          createTime: '2024-01-04 11:00:00',
          createUser: '测试用户'
        }
      ]
      
      return {
        code: 2000,
        data: {
          total: fileList.length,
          list: fileList
        },
        msg: '获取成功'
      }
    }
  },
  {
    url: '/api/file/newFolder',
    method: 'post',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '创建文件夹成功'
      }
    }
  },
  {
    url: '/api/file/getFolderInfo',
    method: 'get',
    response: () => {
      return {
        code: 2000,
        data: {
          id: 1,
          folderName: '新建文件夹',
          parentId: 0
        },
        msg: '获取成功'
      }
    }
  },
  {
    url: '/api/file/rename',
    method: 'put',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '重命名成功'
      }
    }
  },
  {
    url: '/api/file/loadAllFolder',
    method: 'get',
    response: () => {
      return {
        code: 2000,
        data: [
          { id: 1, folderName: '工作文档', parentId: 0 },
          { id: 2, folderName: '项目资料', parentId: 0 },
          { id: 3, folderName: '个人照片', parentId: 0 },
          { id: 4, folderName: '设计稿', parentId: 0 },
          { id: 5, folderName: '2024年', parentId: 1 },
          { id: 6, folderName: '2023年', parentId: 1 }
        ],
        msg: '获取成功'
      }
    }
  },
  {
    url: '/api/file/changeFileFolder',
    method: 'put',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '移动成功'
      }
    }
  },
  {
    url: '/api/file/delFile/:id',
    method: 'delete',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '删除成功'
      }
    }
  },
  {
    url: '/api/file/checkUploadedChunks',
    method: 'get',
    response: ({ query }) => {
      // 模拟没有上传的分片
      return {
        code: 2000,
        data: {
          uploadedChunks: [],
          fileId: null
        },
        msg: '查询成功'
      }
    }
  },
  {
    url: '/api/file/uploadFile',
    method: 'post',
    response: () => {
      // 模拟文件上传成功
      return {
        code: 2000,
        data: {
          id: 'f' + new Date().getTime(),
          status: 'upload_finish' // 上传完成状态
        },
        msg: '上传成功'
      }
    }
  }
]

export default mockList
