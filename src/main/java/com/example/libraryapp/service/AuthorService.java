package com.example.libraryapp.service;

import com.example.libraryapp.entity.Author;
import com.example.libraryapp.repository.AuthorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AuthorService {

    private final AuthorRepository authorRepository;

    public List<Author> findAll() {
        return authorRepository.findAll();
    }

    public Author findById(Long id) {
        return authorRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Author not found with id: " + id));
    }

    @Transactional
    public Author save(Author author) {
        return authorRepository.save(author);
    }

    @Transactional
    public void deleteById(Long id) {
        authorRepository.deleteById(id);
    }

    public List<Author> search(String name) {
        if (name == null || name.isBlank()) {
            return findAll();
        }
        return authorRepository.findByNameContainingIgnoreCase(name);
    }
}