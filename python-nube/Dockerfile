# Python en la nube para Matriz Contable CR (Google Cloud Run u otro servicio de contenedores)
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MPLBACKEND=Agg
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
 && python -c "import matplotlib.pyplot"
COPY servidor.py ejecutor.py ./
# Sin permisos de administrador: el código de la hoja no puede tocar el sistema
RUN useradd --create-home --uid 10001 hoja
USER hoja
EXPOSE 8080
CMD ["python", "-I", "servidor.py"]
