import api from './api';

export async function uploadImage(fileOrFormData) {
  let body = fileOrFormData;
  if (!(fileOrFormData instanceof FormData)) {
    body = new FormData();
    body.append('image', fileOrFormData);
  }

  const { data } = await api.post('/upload/image', body, {
    headers: {
      'Content-Type': undefined, // Let the browser set multipart/form-data with the correct boundary
    },
  });
  return data;
}

export default {
  uploadImage,
};
